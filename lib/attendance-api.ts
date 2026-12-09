import { ApiClient } from "./api-client";
import { browserFetchTransport } from "./http-transport";
export { ApiError } from "./api-client";
const client=new ApiClient(typeof window!=="undefined" ? window.location.origin+"/api/attendance" : "http://127.0.0.1:8085/attendance.php",browserFetchTransport);
export const apiRequest=<T>(action:string,options:Omit<RequestInit,"credentials">={},query:Record<string,string|number>={})=>client.request<T>(action,options,query);
