import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import {testDatabase} from "./postgres-test.mjs";
const test=await testDatabase();
try{
for(const drafts of [false,true]){
const client=new Client({name:"check",version:"1.0"});
await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/studio-mcp.mjs",...(drafts?["--drafts"]:[])],env:{DATABASE_URL:process.env.DATABASE_URL,MEDIA_STORAGE:"local",SITE_ORIGIN:"http://127.0.0.1:3218"}}));
try{
const names=(await client.listTools()).tools.map(t=>t.name);
assert.equal(names.includes("create_draft"),drafts);assert.ok(!names.some(n=>/publish|schedule/.test(n)));
for(const tool of ["check_bottle_text","get_bottle_rules","list_bottles"]) assert.equal(names.includes(tool),drafts);
assert.ok(!names.some(n=>["get_bottle","moderate_bottle","update_bottle_rules"].includes(n)));
if(drafts){
const call=async(name,args)=>JSON.parse((await client.callTool({name,arguments:args})).content[0].text);
assert.equal((await call("check_bottle_text",{text:"免费领 红包"})).pass,false);
assert.equal((await call("get_bottle_rules",{})).stats.blocked,0);
assert.equal((await call("list_bottles",{})).count,0);
const params={slug:"mcp-test",locale:"zh",fields:{title:"本机草稿",content:"测试内容"}};
const row=await call("create_draft",params);assert.equal(row.draft.title,params.fields.title);
assert.equal((await call("create_draft",params)).created,false);
const update={id:row.id,locale:"zh",version:row.version,fields:{title:"更新"}};
assert.equal((await call("update_draft",update)).draft.title,"更新");
assert.ok((await call("update_draft",update)).error);
assert.deepEqual(await call("public_catalog",{kind:"posts"}),[]);
}
}finally{await client.close()}
}
console.log("MCP local stdio checks passed.");
}finally{await test.cleanup()}
