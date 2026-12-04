/*
 * Run from the verified VOCK repository root after npm ci.
 * Standard input contains exactly three newline-terminated lines:
 * verified direct host, direct migration URL, staging owner password.
 */
const { createRequire } = require("node:module");
const path = require("node:path");

class SetupError extends Error {}

async function main() {
  let input = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) {
    input += chunk;
    if (input.length > 8192) throw new SetupError("Bootstrap input exceeds its limit.");
  }
  const lines = input.split(/\r?\n/);
  input = "";
  if (lines.length !== 4 || lines[3] !== "") throw new SetupError("Supply the three inputs through the documented private pipe.");
  const [host, databaseUrl, password] = lines;
  lines.fill("");
  let url;
  try { url = new URL(databaseUrl); } catch { throw new SetupError("Invalid PostgreSQL connection URL."); }
  if (
    !host || url.host !== host || /-pooler\./i.test(url.hostname) ||
    !["postgresql:", "postgres:"].includes(url.protocol) || url.hash ||
    url.pathname !== "/vock_staging" || url.username !== "vock_staging_migrator" ||
    !url.password || url.searchParams.get("sslmode") !== "require" ||
    url.searchParams.get("sslaccept") !== "strict" ||
    [...url.searchParams.keys()].some(key =>
      !["sslmode", "sslaccept"].includes(key) || url.searchParams.getAll(key).length !== 1)
  ) throw new SetupError("Use the independently verified direct staging host, database, role and strict TLS parameters.");
  if (password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    throw new SetupError("Choose a unique password of at least 16 characters and at most 72 UTF-8 bytes.");
  }

  const requireFromRepo = createRequire(path.join(process.cwd(), "package.json"));
  const { PrismaClient } = requireFromRepo("@prisma/client");
  const bcrypt = requireFromRepo("bcryptjs");
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    const [identity] = await prisma.$queryRaw`
      SELECT current_database() AS db, current_user AS role, session_user AS login
    `;
    if (identity?.db !== "vock_staging" || identity.role !== "vock_staging_migrator"
        || identity.login !== "vock_staging_migrator") {
      throw new SetupError("The server did not verify the staging database and migration login.");
    }
    const exists = await prisma.teamMember.findUnique({ where: { username: "admin" }, select: { isOwner: true } });
    if (exists) {
      if (!exists.isOwner) throw new SetupError("The admin username is already occupied by a non-owner. Review it separately.");
      console.log("The staging owner already exists. Its password was left unchanged.");
      return;
    }
    await prisma.teamMember.create({
      data: {
        username: "admin", name: "VOCK Staging Admin", passwordHash: await bcrypt.hash(password, 10),
        isOwner: true, canBookings: true, canSets: true, canPricing: true, canTeam: true,
        canSettings: true, canPortfolio: true,
      },
      select: { id: true },
    });
    console.log("Staging owner created. Sign in as admin with the password saved in your password manager.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error(error instanceof SetupError ? error.message : "Staging admin bootstrap failed. No credentials or query details were printed.");
  process.exitCode = 1;
});
