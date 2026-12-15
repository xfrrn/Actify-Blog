import {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import {StdioServerTransport} from "@modelcontextprotocol/sdk/server/stdio.js";
import {z} from "zod";
import {getContent,importDraft,publishedContent,updateContent,CmsError} from "../src/lib/cms-store.ts";
import {emptyTranslation,slugSchema,localeSchema,translationSchema} from "../src/lib/cms-types.ts";
import {uploadImage} from "../src/lib/media.ts";
import {bottleReads} from "./bottle-tools.mjs";
import {bottleDesk,testNote} from "../src/lib/drift/rules.ts";
import {reviewQueue} from "../src/lib/drift/store.ts";
const local=(value)=>["127.0.0.1","localhost","[::1]"].includes(new URL(value).hostname);
if(!local(process.env.DATABASE_URL)||!local(process.env.SITE_ORIGIN)||process.env.MEDIA_STORAGE!=="local")throw Error("Studio MCP requires local PostgreSQL, local media and a loopback preview.");
const server=new McpServer({name:"actify-studio",version:"1.0.0"});
const edit=process.argv.includes("--drafts");
const result=value=>({content:[{type:"text",text:JSON.stringify(value)}]});
function tool(name,description,inputSchema,run){
 server.registerTool(name,{description,inputSchema},async args=>{try{return result(await run(args))}catch(e){return {...result({error:e instanceof CmsError?e.message:"Operation failed. Check local settings and input."}),isError:true}}});
}
tool("public_catalog","Read public articles and projects, with no draft data.",{kind:z.enum(["posts","projects"])},async({kind})=>(await publishedContent(kind)).map(({slug,published})=>({slug,published})));
if(edit){
bottleReads(tool,{desk:bottleDesk,test:testNote,list:reviewQueue});
const id=z.uuid(),locale=localeSchema;
const summary=(entry,lang)=>({id:entry.id,version:entry.version,slug:entry.slug,draft:entry.data[lang],preview:process.env.SITE_ORIGIN+"/admin/posts/"+entry.id+"/preview?locale="+lang});
tool("read_draft","Read a local draft and obtain an authenticated preview URL.",{id,locale},async({id,locale})=>summary(await getContent("posts",id),locale));
tool("create_draft","Create a new local draft. A duplicate slug is skipped. Never publishes.",{slug:slugSchema,locale,fields:translationSchema.partial()},async({slug,locale,fields})=>{
const created=await importDraft(slug,locale,{...emptyTranslation(),...fields},"mcp");
return created.created?summary(await getContent("posts",created.id),locale):{created:false,reason:"slug exists"}});
tool("update_draft","Update one language using its current version. Review before applying.",{id,locale,version:z.int().positive(),fields:translationSchema.partial()},async({id,locale,version,fields})=>{
 const p=await getContent("posts",id);
 return summary(await updateContent("posts",id,{action:"save",source:"mcp",version,locale,slug:p.slug,data:{...p.data,[locale]:{...emptyTranslation(),...p.data[locale],...fields}}}),locale)});
tool("upload_image","Upload local media from provided image bytes.",{name:z.string().max(160),mime:z.enum(["image/jpeg","image/png","image/webp","image/gif"]),base64:z.string().max(14000000)},async({name,mime,base64})=>uploadImage(Buffer.from(base64,"base64"),name,mime));
}
await server.connect(new StdioServerTransport());
