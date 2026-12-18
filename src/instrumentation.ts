import type {Instrumentation} from "next";
export const onRequestError:Instrumentation.onRequestError=async(error,_request,context)=>{
 if(process.env.NEXT_RUNTIME!=="nodejs")return;
 const {recordIncident}=await import("./lib/incidents");
 const operation=context.routeType==="action"?"server.action":context.routeType==="route"?"server.api":"server.page";
 await recordIncident(operation,error);
};
