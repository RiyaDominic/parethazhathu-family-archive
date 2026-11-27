import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "../db";
import { useCopy } from "./copy";

type Plan={id:string;name:string|null;media_count:number;relationship_count:number;linked_account:boolean;private_address_count:number;version:string};
type Pending={member_id:string;created_at:string};
export default function Privacy() {
  const t=useCopy(), cache=useQueryClient();
  const [target,setTarget]=useState(""),[confirmation,setConfirmation]=useState(""),[plan,setPlan]=useState<Plan|null>(null),[checked,setChecked]=useState(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const pending=useQuery({queryKey:["privacy-removals"],queryFn:async()=>{
    const r=await db.functions.invoke<Pending[]>("privacy-removal",{body:{action:"pending"}});
    if(r.error)throw r.error;return r.data??[];
  }});
  async function submit(action:"preview"|"remove"|"resume",id:string){
    setBusy(true);setMessage("");
    if(action==="preview")setPlan(null);
    try{
      const r=await db.functions.invoke("privacy-removal",{body:{action,target:id,...(action==="remove"?{expected:plan,confirmation}: {})}});
      if(r.error)throw r.error;
      if(action==="preview")setPlan(r.data as Plan);
      else{
        setPlan(null);setTarget("");setConfirmation("");setChecked(false);
        await cache.invalidateQueries();setMessage(t("erasureCompleted"));
      }
    }catch{
      setMessage(t(action==="preview"?"erasureLookupFailed":"erasureFailed"));await pending.refetch();
    }finally {setBusy(false)}
  }
  return <section className="admin-settings admin-erasure">
    <h2>{t("removePrivateRecord")}</h2><p>{t("removalScope")}</p>
    <form onSubmit={e=>{e.preventDefault();void submit("preview",target.trim())}}>
      <label>{t("livingRecordId")}<input required value={target} maxLength={36} pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" onChange={e=>{setTarget(e.target.value);setPlan(null);setChecked(false);setConfirmation("")}}/></label>
      <button disabled={busy}>{t("reviewRemoval")}</button>
    </form>
    {plan&&<form onSubmit={e=>{e.preventDefault();void submit("remove",plan.id)}}>
      <h3>{plan.name || plan.id}</h3><dl className="admin-removal-facts">{[
        [t("filesToRemove"),plan.media_count],[t("relationshipsToRemove"),plan.relationship_count],[t("soleAddresses"),plan.private_address_count],
        [t("linkedAccount"),t(plan.linked_account?"yes":"no")],
      ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <label>{t("confirmMemberId")}<input required value={confirmation} onChange={e=>setConfirmation(e.target.value.trim())} autoComplete="off"/></label>
      <label className="admin-check"><input type="checkbox" checked={checked} required onChange={e=>setChecked(e.target.checked)}/>{t("verifyRemoval")}</label>
      <button disabled={busy || !checked || confirmation!==plan.id}>{t("erasePermanently")}</button>
    </form>}
    {pending.data&&pending.data.length>0&&<div><h3>{t("pendingErasures")}</h3>{pending.data.map(p=><div key={p.member_id}><code>{p.member_id}</code> <button disabled={busy} onClick={()=>void submit("resume",p.member_id)}>{t("resumeCleanup")}</button></div>)}</div>}
    {pending.isError&&<p role="alert">{t("pendingUnavailable")} <button onClick={()=>void pending.refetch()}>{t("retry")}</button></p>}
    <p role="status">{message}</p>
  </section>
}
