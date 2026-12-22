import { catalogueConfig } from "./catalogue.ts";
import { parse } from "@std/yaml";
import type { SiteConfig } from "../types.ts";

const configPath = Deno.env.get("SDX_UI_CONFIG") ??
  new URL("../config.yaml", import.meta.url);
const configText = await Deno.readTextFile(configPath);
export const config = catalogueConfig(parse(configText) as SiteConfig);
