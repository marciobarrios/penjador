// One file per area and language, in messages/<locale>/<area>.json.
import caCommon from "../../messages/ca/common.json";
import caAuth from "../../messages/ca/auth.json";
import caShirt from "../../messages/ca/shirt.json";
import caSocial from "../../messages/ca/social.json";
import caExplore from "../../messages/ca/explore.json";
import caSettings from "../../messages/ca/settings.json";
import caBadges from "../../messages/ca/badges.json";
import caLegal from "../../messages/ca/legal.json";
import caAdmin from "../../messages/ca/admin.json";
import esCommon from "../../messages/es/common.json";
import esAuth from "../../messages/es/auth.json";
import esShirt from "../../messages/es/shirt.json";
import esSocial from "../../messages/es/social.json";
import esExplore from "../../messages/es/explore.json";
import esSettings from "../../messages/es/settings.json";
import esBadges from "../../messages/es/badges.json";
import esLegal from "../../messages/es/legal.json";
import esAdmin from "../../messages/es/admin.json";
import enCommon from "../../messages/en/common.json";
import enAuth from "../../messages/en/auth.json";
import enShirt from "../../messages/en/shirt.json";
import enSocial from "../../messages/en/social.json";
import enExplore from "../../messages/en/explore.json";
import enSettings from "../../messages/en/settings.json";
import enBadges from "../../messages/en/badges.json";
import enLegal from "../../messages/en/legal.json";
import enAdmin from "../../messages/en/admin.json";

const ca = {
  common: caCommon,
  auth: caAuth,
  shirt: caShirt,
  social: caSocial,
  explore: caExplore,
  settings: caSettings,
  badges: caBadges,
  legal: caLegal,
  admin: caAdmin,
};
const es = {
  common: esCommon,
  auth: esAuth,
  shirt: esShirt,
  social: esSocial,
  explore: esExplore,
  settings: esSettings,
  badges: esBadges,
  legal: esLegal,
  admin: esAdmin,
};
const en = {
  common: enCommon,
  auth: enAuth,
  shirt: enShirt,
  social: enSocial,
  explore: enExplore,
  settings: enSettings,
  badges: enBadges,
  legal: enLegal,
  admin: enAdmin,
};

export const messages = { ca, es, en };
export type Messages = typeof en;
