import {mailEnabled,deliverDigests,digestPreview} from "../src/lib/readers.ts";
import {closeDatabase} from "../src/lib/cms-db.ts";
try{
 if(process.argv.includes("--send")){
 if(!await mailEnabled())throw Error("Mail disabled");
 console.log("Delivered",await deliverDigests());
 }else for(const locale of ["zh","en"])console.log(locale,await digestPreview(locale,"")||"(empty)");
}finally{await closeDatabase()}
