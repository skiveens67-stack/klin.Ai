import test from "node:test";
import assert from "node:assert/strict";
import {repositoryReadUrl,repositoryMetadata} from "../lib/klin-github-repository-read.ts";
test("fixed host and valid repository path",()=>{assert.equal(repositoryReadUrl("sample-owner","demo.app"),"https://api.github.com/repos/sample-owner/demo.app");for(const [a,b] of [["evil.com/x","r"],["good","../other"],["good",".."],["good","a?b"],["good","a%2fb"],["good","https://evil.invalid"]])assert.equal(repositoryReadUrl(a,b),null)});
test("only intended metadata is returned",()=>{const input={full_name:"Owner/Repo",private:true,default_branch:"main",archived:false,description:"Example",secret:"not returned"};assert.deepEqual(repositoryMetadata(input,"owner","repo"),{name:"Owner/Repo",private:true,defaultBranch:"main",archived:false,description:"Example"});assert.equal(repositoryMetadata(input,"another","repo"),null)});
