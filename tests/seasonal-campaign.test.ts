import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAMPAIGN,SEASON_PRESETS,SEASON_TEMPLATES,parseSeasonCampaign,validSeasonDate,cairoSeasonDay,campaignStatus,activeSeasonCampaign,canManageSeasons,seasonParticleCount,decodeSeasonEnvelope,seasonHeroAttributes} from "../src/lib/seasonal-campaign";

test("all four templates validate and retain bounded configurable fields",()=>{
 for(const preset of SEASON_PRESETS){
  const campaign={...DEFAULT_CAMPAIGN,preset,...SEASON_TEMPLATES[preset]};
  assert.deepEqual(parseSeasonCampaign(campaign),campaign);
 }
});
test("strict validation rejects forged presets, invalid colors, extra keys, bad dates and oversized greetings",()=>{
 for(const input of [
  {...DEFAULT_CAMPAIGN,preset:"arbitrary"},
  {...DEFAULT_CAMPAIGN,accent:"url(https://evil.test)"},
  {...DEFAULT_CAMPAIGN,unknown:true},
  {...DEFAULT_CAMPAIGN,start:"2026-02-30"},
  {...DEFAULT_CAMPAIGN,end:"2026-12-21"},
  {...DEFAULT_CAMPAIGN,greetingAr:"x".repeat(73)},
  {...DEFAULT_CAMPAIGN,density:"unbounded"},
  {...DEFAULT_CAMPAIGN,logoShimmer:"yes"},
  {...DEFAULT_CAMPAIGN,labelEn:"x\n"},
 ])assert.equal(parseSeasonCampaign(input),null);
 assert.equal(validSeasonDate("2028-02-29"),true);
 assert.equal(validSeasonDate("2027-02-29"),false);
});
test("default New Year switches at Cairo midnight, with inclusive end day",()=>{
 assert.equal(campaignStatus(DEFAULT_CAMPAIGN,Date.parse("2026-12-21T21:59:59Z")),"scheduled");
 assert.equal(campaignStatus(DEFAULT_CAMPAIGN,Date.parse("2026-12-21T22:00:00Z")),"active");
 assert.equal(campaignStatus(DEFAULT_CAMPAIGN,Date.parse("2027-01-03T21:59:59Z")),"active");
 assert.equal(campaignStatus(DEFAULT_CAMPAIGN,Date.parse("2027-01-03T22:00:00Z")),"expired");
});
test("Cairo summer date is not a fixed UTC+02 offset",()=>{
 assert.equal(cairoSeasonDay(Date.parse("2027-07-01T20:59:59Z")),"2027-07-01");
 assert.equal(cairoSeasonDay(Date.parse("2027-07-01T21:00:00Z")),"2027-07-02");
});
test("saved disabled campaign is authoritative even on the old forced preview link",()=>{
 const now=Date.parse("2026-12-23T16:00:00Z");
 const disabled={...DEFAULT_CAMPAIGN,enabled:false};
 assert.equal(activeSeasonCampaign(disabled,now,true,"2027"),null);
 assert.equal(activeSeasonCampaign(null,now,true,"off"),null);
 assert.equal(activeSeasonCampaign(null,now,false,"off")?.preset,"new-year");
 assert.equal(activeSeasonCampaign(null,Date.parse("2028-01-01T12:00:00Z"),false,"2027"),null);
 assert.equal(activeSeasonCampaign(null,Date.parse("2028-01-01T12:00:00Z"),true,"2027")?.preset,"new-year");
});
test("manager can schedule a new preset while disabled or outside its window",()=>{
 const c={...DEFAULT_CAMPAIGN,...SEASON_TEMPLATES.eid,preset:"eid" as const,start:"2027-03-10",end:"2027-03-12"};
 assert.equal(activeSeasonCampaign(c,Date.parse("2027-03-09T10:00Z")),null);
 assert.equal(activeSeasonCampaign(c,Date.parse("2027-03-11T10:00Z"))?.preset,"eid");
 assert.equal(activeSeasonCampaign(c,Date.parse("2027-03-13T10:00Z")),null);
});
test("bounded particles and mobile budget",()=>{
 assert.equal(seasonParticleCount("balanced"),28);assert.equal(seasonParticleCount("balanced",true),14);
 assert.equal(seasonParticleCount("high"),36);assert.equal(seasonParticleCount("high",true),18);
 assert.equal(seasonParticleCount("low"),14);assert.equal(seasonParticleCount("low",true),7);
 assert.equal(seasonParticleCount("none"),0);
});
test("campaign settings permission and envelope metadata",()=>{
 assert.equal(canManageSeasons(null),false);assert.equal(canManageSeasons({canSettings:false}),false);assert.equal(canManageSeasons({canSettings:true}),true);
 const envelope={campaign:DEFAULT_CAMPAIGN,updatedAt:"2026-12-22T13:00:00Z",updatedBy:"Admin"};
 assert.deepEqual(decodeSeasonEnvelope(JSON.stringify(envelope)),envelope);
 assert.equal(decodeSeasonEnvelope("[]"),null);assert.equal(decodeSeasonEnvelope(JSON.stringify({...envelope,campaign:{...DEFAULT_CAMPAIGN,accent:"bad"}})),null);
});
test("season attributes are absent outside the campaign and reflect toggle choices",()=>{
 assert.equal(seasonHeroAttributes(null)["data-seasonal"],undefined);
 assert.equal(seasonHeroAttributes(DEFAULT_CAMPAIGN)["data-seasonal"],"yes");
 const c={...DEFAULT_CAMPAIGN,preset:"ramadan" as const,buttonShimmer:false,logoShimmer:false};
 assert.equal(seasonHeroAttributes(c,true)["data-new-year"],undefined);
 assert.equal(seasonHeroAttributes(c,true)["data-season-preset"],"ramadan");
 assert.equal(seasonHeroAttributes(c,true)["data-season-logo"],undefined);
 assert.equal(seasonHeroAttributes(c,true)["data-season-button"],undefined);
 assert.equal(seasonHeroAttributes(c,true)["data-season-preview-motion"],"yes");
});

test("cinematic New Year switch is independent of golden snow and cannot leak into other presets",()=>{
 assert.equal(seasonHeroAttributes(DEFAULT_CAMPAIGN)["data-season-cinematic"],"yes");
 assert.equal(seasonHeroAttributes({...DEFAULT_CAMPAIGN,density:"none"})["data-season-cinematic"],"yes");
 assert.equal(seasonHeroAttributes({...DEFAULT_CAMPAIGN,cinematicFestive:false})["data-season-cinematic"],undefined);
 assert.equal(seasonHeroAttributes(null)["data-season-cinematic"],undefined);
 for(const preset of SEASON_PRESETS.filter(p=>p!=="new-year")){
  assert.equal(SEASON_TEMPLATES[preset].cinematicFestive,false);
  assert.equal(seasonHeroAttributes({...DEFAULT_CAMPAIGN,preset,cinematicFestive:true})["data-season-cinematic"],undefined);
 }
 assert.equal(seasonHeroAttributes(activeSeasonCampaign({...DEFAULT_CAMPAIGN,enabled:false},Date.parse("2026-12-23T10:00Z")))["data-season-cinematic"],undefined);
});
test("existing campaigns and discarded hats preview settings migrate without accepting invalid keys",()=>{
 const {cinematicFestive:_,...legacy}=DEFAULT_CAMPAIGN;
 assert.deepEqual(parseSeasonCampaign(legacy),DEFAULT_CAMPAIGN);
 assert.deepEqual(parseSeasonCampaign({...legacy,festiveHats:true}),DEFAULT_CAMPAIGN);
 assert.equal(parseSeasonCampaign({...legacy,preset:"ramadan"})?.cinematicFestive,false);
 assert.equal(parseSeasonCampaign({...legacy,festiveHats:"yes"}),null);
 assert.equal(parseSeasonCampaign({...legacy,cinematicFestive:"yes"}),null);
 assert.equal(parseSeasonCampaign({...legacy,unexpected:true}),null);
 assert.deepEqual(parseSeasonCampaign({...DEFAULT_CAMPAIGN,cinematicFestive:false}),{...DEFAULT_CAMPAIGN,cinematicFestive:false});
});
