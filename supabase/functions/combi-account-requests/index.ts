import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"https://kaidevious.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Vary":"Origin"};
const json=(body:any,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"POST required"},405);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return json({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
 const {data:{user},error:authError}=await userClient.auth.getUser(token);
 if(authError||!user||user.is_anonymous)return json({error:"A verified, non-anonymous account is required"},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:any={};try{body=await req.json()}catch{return json({error:"Invalid JSON body"},400)}
 if(body.action==="export"){
  const uid=user.id,result:any={generated_at:new Date().toISOString(),account:{id:uid,email:user.email,created_at:user.created_at},data:{}};
  const queries:any[]=[
   ["profile",()=>admin.from("profiles").select("*").eq("id",uid)],
   ["posts",()=>admin.from("posts").select("*").eq("author_id",uid)],
   ["follows_sent",()=>admin.from("follows").select("*").eq("follower_id",uid)],
   ["follows_received",()=>admin.from("follows").select("*").eq("following_id",uid)],
   ["likes",()=>admin.from("post_likes").select("*").eq("user_id",uid)],
   ["comments",()=>admin.from("post_comments").select("*").eq("author_id",uid)],
   ["kroup_memberships",()=>admin.from("kroup_members").select("*").eq("user_id",uid)],
   ["kroups_created",()=>admin.from("kroups").select("*").eq("created_by",uid)],
   ["friend_requests_sent",()=>admin.from("friend_requests").select("*").eq("sender_id",uid)],
   ["friend_requests_received",()=>admin.from("friend_requests").select("*").eq("recipient_id",uid)],
   ["blocks_made",()=>admin.from("user_blocks").select("*").eq("blocker_id",uid)],
   ["blocks_received",()=>admin.from("user_blocks").select("*").eq("blocked_id",uid)],
   ["privacy_settings",()=>admin.from("privacy_settings").select("*").eq("user_id",uid)],
   ["reports",()=>admin.from("content_reports").select("*").eq("reporter_id",uid)],
   ["moderation_actions",()=>admin.from("moderation_actions").select("*").eq("subject_user_id",uid)],
   ["appeals",()=>admin.from("moderation_appeals").select("*").eq("appellant_id",uid)],
   ["notifications",()=>admin.from("notifications").select("*").eq("user_id",uid)],
   ["security_events",()=>admin.from("security_events").select("*").eq("user_id",uid)],
   ["account_requests",()=>admin.from("account_requests").select("*").eq("user_id",uid)],
   ["conversation_memberships",()=>admin.from("conversation_members").select("*").eq("user_id",uid)]
  ];
  for(const [name,run] of queries){const r=await run();if(r.error)return json({error:"Export failed while reading "+name},500);result.data[name]=r.data||[]}
  const ids=(result.data.conversation_memberships||[]).map((x:any)=>x.conversation_id);
  for(const [name,table] of [["messages","messages"],["conversations","conversations"]] as const){
   const r=ids.length?(name==="messages"?await admin.from(table).select("*").in("conversation_id",ids):await admin.from(table).select("*").in("id",ids)):{data:[],error:null};
   if(r.error)return json({error:"Export failed while reading "+name},500);result.data[name]=r.data||[];
  }
  const postIds=(result.data.posts||[]).map((x:any)=>x.id);
  const vr=postIds.length?await admin.from("videos").select("*").in("post_id",postIds):{data:[],error:null};
  if(vr.error)return json({error:"Export failed while reading videos"},500);result.data.videos=vr.data||[];
  return new Response(JSON.stringify(result,null,2),{status:200,headers:{...cors,"Content-Type":"application/json","Content-Disposition":'attachment; filename="combi-account-export.json"'}});
 }
 if(body.action==="delete"){
  if(body.confirmation!=="DELETE MY COMBI ACCOUNT")return json({error:"Type the exact confirmation phrase to continue"},400);
  let claims:any={};try{claims=JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")))}catch{return json({error:"Session could not be verified"},401)}
  if(!claims.auth_time||Date.now()/1000-Number(claims.auth_time)>900)return json({error:"For safety, sign out and back in, then retry within 15 minutes"},403);
  const uid=user.id,request=await admin.from("account_requests").insert({user_id:uid,request_type:"deletion",status:"processing"}).select("id").single();
  if(request.error)return json({error:"Could not create deletion record"},500);
  try{
   const removeFolder=async(prefix:string):Promise<void>=>{
    const listing=await admin.storage.from("combi-media").list(prefix,{limit:100});if(listing.error)throw listing.error;
    const files:string[]=[];
    for(const item of listing.data||[]){const path=prefix?prefix+"/"+item.name:item.name;if(item.id===null)await removeFolder(path);else files.push(path)}
    if(files.length){const r=await admin.storage.from("combi-media").remove(files);if(r.error)throw r.error}
   };
   await removeFolder(uid);
   const cleanups:any[]=[
    ["user_blocks","blocker_id"],["user_blocks","blocked_id"],["friend_requests","sender_id"],["friend_requests","recipient_id"],
    ["privacy_settings","user_id"],["content_reports","reporter_id"],["moderation_appeals","appellant_id"],
    ["security_events","user_id"],["account_requests","user_id"],["notifications","actor_id"],
    ["content_labels","applied_by"],["moderation_actions","moderator_id"],["moderation_actions","subject_user_id"]
   ];
   for(const [table,column] of cleanups){const r=await admin.from(table).delete().eq(column,uid);if(r.error)throw r.error}
   const deleted=await admin.auth.admin.deleteUser(uid);if(deleted.error)throw deleted.error;
   return json({success:true,message:"Your CombI account and associated profile data have been deleted."});
  }catch(_e){
   await admin.from("account_requests").update({status:"failed"}).eq("user_id",uid).eq("request_type","deletion");
   return json({error:"Deletion could not be completed. Contact CombI support before retrying."},500);
  }
 }
 return json({error:"Unknown action"},400);
});
