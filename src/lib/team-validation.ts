export const passwordHint = "كلمة السر لازم تكون 12 حرف على الأقل وبحد أقصى 72 بايت. الحروف العربية بتاخد أكتر من بايت.";
export function memberError(input:{name:string;username:string;password:string}){
  if (!input.name.trim() || input.name.trim().length > 150) return "اكتب اسم من 1 إلى 150 حرف";
  if (!input.username.trim() || input.username.trim().length > 100) return "اكتب اسم مستخدم من 1 إلى 100 حرف";
  if (input.password.length < 12 || !input.password.trim() || new TextEncoder().encode(input.password).length > 72) return passwordHint;
  return "";
}
