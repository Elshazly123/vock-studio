import type {Instrumentation} from "next";
import {isExpectedFrameworkResponse,routeIncident,safeLabels} from "./lib/incident-policy";
export const onRequestError:Instrumentation.onRequestError=async(error,_request,context)=>{
 if(isExpectedFrameworkResponse(error))return;
 if(process.env.NEXT_RUNTIME!=="nodejs"){
  console.error(JSON.stringify({type:"vock.incident",...safeLabels("server.edge","system"),time:new Date().toISOString()}));
  return;
 }
 const {recordIncident}=await import("./lib/incidents");
 await recordIncident(routeIncident(context),error);
};
