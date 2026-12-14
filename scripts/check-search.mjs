import assert from "node:assert/strict";
import {searchMetrics} from "../src/lib/search-metrics.ts";
assert.equal(await searchMetrics({}),null);
const env={SEO_WORKER_ORIGIN:"https://worker.example.test",SEO_WORKER_PROJECT:"example",SEO_WORKER_READ_TOKEN:"mock"};
let requests=0;
const data=await searchMetrics(env,async(url,options)=>{
requests++;
assert.equal(options.redirect,"error");
assert.equal(url.pathname,"/api/integrations/v1/project-data/projects/example/search-console/details");
assert.equal(url.searchParams.get("dimension"),"page");
return Response.json({rows:[{value:"https://actify.cc/zh/blog/demo",clicks:1,impressions:9},{value:"https://actify.cc/",clicks:10,impressions:12}],checked_days:25,limited_days:1,retained_days:2,total:2});
},new Date("2026-12-14T22:00:00Z"));
assert.equal(requests,2);assert.equal(data.recent.rows.length,1);assert.equal(data.recent.end,"2026-12-13");assert.equal(data.recent.start,"2026-11-16");assert.equal(data.previous.end,"2026-11-15");
console.log("SEO Worker read-only adapter checks passed with simulated data.");
