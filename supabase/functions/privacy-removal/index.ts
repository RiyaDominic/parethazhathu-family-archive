import { z } from "npm:zod@4.6.7";
import { clients, endpoint, HttpError, uuid } from "../_shared/media.ts";

const request = z.discriminatedUnion("action", [
  z.object({action:z.literal("preview"),target:uuid}),
  z.object({action:z.literal("remove"),target:uuid,confirmation:uuid,expected:z.record(z.string(),z.unknown())}),
  z.object({action:z.literal("resume"),target:uuid}),
  z.object({action:z.literal("pending")}),
]);
const jobShape = z.object({
  account_id:uuid.nullable(),
  complete:z.boolean(),
  objects:z.array(z.object({
    bucket:z.enum(["member-photos","gallery","house","documents"]),
    path:z.string().min(1),
  })),
});

endpoint(async req => {
  const { caller, service, storage }=await clients(req);
  const role=await caller.rpc("is_super_admin");
  if(role.error || !role.data)throw new HttpError(403,"Super administrator required.");
  const body=request.parse(await req.json());
  if(body.action==="pending"){
    const result=await caller.rpc("pending_privacy_removals");
    if(result.error)throw new HttpError(503,"Removal list unavailable.");
    return result.data;
  }
  if(body.action==="preview"){
    const result=await caller.rpc("privacy_removal_preview",{target:body.target});
    if(result.error)throw new HttpError(404,"Living member unavailable for removal.");
    return result.data;
  }
  if(body.action==="remove"){
    const prepared=await caller.rpc("prepare_privacy_removal",{target:body.target,confirmation:body.confirmation,expected:body.expected});
    if(prepared.error)throw new HttpError(409,"Records changed or removal is restricted. Review again.");
  }
  const found=await caller.rpc("privacy_cleanup_job",{target:body.target});
  if(found.error || !found.data)throw new HttpError(404,"Removal job unavailable.");
  const job=jobShape.parse(found.data);
  if(job.complete)return {complete:true};
  for(const bucket of ["member-photos","gallery","house","documents"] as const){
    const paths=job.objects.filter(f=>f.bucket===bucket).map(f=>f.path);
    for(let i=0;i<paths.length;i+=100){
      const removed=await storage.from(bucket).remove(paths.slice(i,i+100));
      if(removed.error)throw new HttpError(503,"File cleanup pending. Resume the removal.");
    }
  }
  if(job.account_id){
    const removed=await service.auth.admin.deleteUser(job.account_id);
    if(removed.error && removed.error.status!==404 && removed.error.code!=="user_not_found")
      throw new HttpError(503,"Account cleanup pending. Resume the removal.");
  }
  const finished=await service.rpc("finish_privacy_removal",{target:body.target});
  if(finished.error)throw new HttpError(503,"Cleanup acknowledgement pending. Resume the removal.");
  return {complete:true};
});
