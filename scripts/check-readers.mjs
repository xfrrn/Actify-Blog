import assert from "node:assert/strict";
import {testDatabase} from "./postgres-test.mjs";
import {database} from "../src/lib/cms-db.ts";
import {emptyTranslation} from "../src/lib/cms-types.ts";
import {importDraft,updateContent} from "../src/lib/cms-store.ts";
import {deliverDigests,issueLogin,reader,redeem,revoke,unsubscribe} from "../src/lib/readers.ts";
const test=await testDatabase();
try{
 const letters=[];const send=async(_to,_subject,body)=>letters.push(body);
 await issueLogin("example@example.test","zh",send);
 const token=letters.pop().split("#login=")[1];
 const session=await redeem(token);
 await assert.rejects(()=>redeem(token));
 const profile=await reader(session);assert.equal(profile.subscribed,false);
 const db=await database();
 await db.query("UPDATE readers SET subscribed=true,topic='SEO' WHERE id=$1",[profile.id]);
 const {id}=await importDraft("reader-test","zh",{...emptyTranslation(),title:"订阅测试",description:"摘要",category:"@seo",content:"正文"});
 assert.equal(await deliverDigests(send),0);
 await updateContent("posts",id,{action:"publish",locale:"zh",version:1});
 await Promise.all([deliverDigests(send),deliverDigests(send)]);assert.equal(letters.length,1);
 const mail=letters.pop();assert.ok(mail.includes("/zh/blog/reader-test"));
 await unsubscribe(mail.split("#unsubscribe=")[1]);assert.equal((await reader(session)).subscribed,false);
 await revoke(session);assert.equal(await reader(session),null);
 console.log("Reader and weekly digest tests passed with in-memory mail.");
}finally{await test.cleanup()}
