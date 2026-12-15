import {createConnection} from "node:net";
import {connect as connectTls} from "node:tls";

/** Verify the actual PostgreSQL endpoint accepts TLS and presents a trusted hostname certificate.
 * No credentials are sent by this probe. Prisma independently requires strict TLS on its own connection.
 */
export async function verifyDatabaseTransport(connectionUrl: string): Promise<void> {
 const url=new URL(connectionUrl);
 const host=url.hostname;
 const port=Number(url.port||5432);
 if(!host.endsWith(".neon.tech")||port!==5432||url.searchParams.get("sslmode")!=="require"||url.searchParams.get("sslaccept")!=="strict")throw Error("Production transport requires the verified Neon endpoint and strict TLS.");
 await new Promise<void>((resolve,reject)=>{
  const raw=createConnection({host,port});
  let secure: ReturnType<typeof connectTls>|undefined;
  let finished=false;
  const timer=setTimeout(()=>finish(false),10000);
  function finish(ok:boolean){
   if(finished)return;
   finished=true;clearTimeout(timer);secure?.destroy();raw.destroy();
   if(ok)resolve();else reject(Error("Production PostgreSQL TLS certificate verification failed."));
  }
  raw.once("error",()=>finish(false));
  raw.once("connect",()=>{
   const request=Buffer.alloc(8);request.writeInt32BE(8,0);request.writeInt32BE(80877103,4);raw.write(request);
  });
  raw.once("data",data=>{
   if(data.length!==1||data[0]!==83){finish(false);return;}
   try{
    secure=connectTls({socket:raw,servername:host,rejectUnauthorized:true,minVersion:"TLSv1.2"},()=>finish(secure?.authorized===true&&secure.encrypted===true));
    secure.once("error",()=>finish(false));
   }catch{finish(false);}
  });
  raw.once("close",()=>finish(false));
 });
}
