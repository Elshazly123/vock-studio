import type {Locale} from "./i18n";

export const ROUTE_LOCALE_HEADER="x-vock-route-locale";
const publicPath=/^\/(?:sets(?:\/[a-z0-9-]{1,80})?|portfolio(?:\/[a-z0-9-]{1,80})?|pricing|policy)?$/;
const servicePath=/^\/(en\/)?services\/[a-z0-9-]{1,80}$/;
export function basePublicPath(path:string):string {
 if(path==="/ar")return "/";
 if(path.startsWith("/ar/")&&publicPath.test(path.slice(3)))return path.slice(3);
 return path;
}
export function isLocalizedPublicPath(path:string){return publicPath.test(basePublicPath(path));}
export function explicitRouteLocale(path:string):Locale|undefined{
 if(servicePath.test(path))return path.startsWith("/en/")?"en":"ar";
 if((path==="/ar"||path.startsWith("/ar/"))&&isLocalizedPublicPath(path))return "ar";
}
export function localizedPublicPath(path:string,locale:Locale){
 const match=path.match(/^([^?#]*)([?#].*)?$/);
 if(!match)return path;
 const [,pathname,suffix=""]=match;
 if(servicePath.test(pathname))return (locale==="en"?"/en":"")+pathname.replace(/^\/en(?=\/services)/,"")+suffix;
 const base=basePublicPath(pathname);
 if(!publicPath.test(base))return path;
 return (locale==="ar"?(base==="/"?"/ar":"/ar"+base):base)+suffix;
}
export function alternatePublicPaths(path:string){
 if(!isLocalizedPublicPath(path)&&!servicePath.test(path))return undefined;
 return {"ar-EG":localizedPublicPath(path,"ar"),en:localizedPublicPath(path,"en"),"x-default":localizedPublicPath(path,"en")};
}
