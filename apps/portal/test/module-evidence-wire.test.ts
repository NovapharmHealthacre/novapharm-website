import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {decodeModuleEvidenceStatus} from "../lib/module-evidence-wire.mjs";

const cases=JSON.parse(readFileSync(new URL("../lib/module-evidence-wire-fixtures.json",import.meta.url),"utf8")) as Array<{label:string;expected:string;data:unknown;valid:boolean}>;
test("all shared module evidence status wire cases",()=>{for(const c of cases)assert.equal(Boolean(decodeModuleEvidenceStatus(c.data,c.expected)),c.valid,c.label);});
