export function packageQuery(id:unknown,hours:unknown){
 if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||!["number","string"].includes(typeof hours)||!/^([1-9]|1[0-9]|2[0-4])$/.test(String(hours)))return "";
 return "?"+new URLSearchParams({categoryId:id,hours:String(hours)}).toString();
}
export function clock(value:string,ar:boolean,add=0){
 const hour=Number(value.slice(0,2))+add;
 const h=hour%24;
 const display=ar?String(h%12||12)+value.slice(2)+(h<12?" ص":" م"):String(h).padStart(2,"0")+value.slice(2);
 return display+(hour>=24?(ar?" (اليوم التالي)":" (+1 day)"):"");
}
