import { test, expect } from "@playwright/test";

test("signed-in account edits its own profile and navigates account sections (mock backend)", async ({page})=>{
 const id="00000000-0000-4000-8000-000000000001";
 const user={id,aud:"authenticated",role:"authenticated",email:"review@example.invalid",email_confirmed_at:"2026-12-01T00:00:00Z",created_at:"2026-12-01T00:00:00Z",app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]};
 const b64=(v:object)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const expires_at=Math.floor(Date.now()/1000)+3600;
 const access_token=b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:id,exp:expires_at,aal:"aal1",session_id:id,role:"authenticated"})+".c2ln";
 const session={access_token,refresh_token:"test-refresh-token",token_type:"bearer",expires_at,expires_in:3600,user};
 await page.addInitScript(({session})=>{localStorage.setItem("sb-bxuhcbfdoaflsgbxiqei-auth-token",JSON.stringify(session));localStorage.setItem("lang","en");},{session});
 let profile={id,full_name:"Review User",address:"",avatar_url:null,email:user.email,phone:null,preferences:{},created_at:user.created_at,updated_at:user.created_at};
 let writes=0;
 await page.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==="http://127.0.0.1:3000")return route.continue();
   const headers={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept,accept-profile,content-profile","access-control-allow-methods":"GET,POST,PATCH,OPTIONS"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   if(url.pathname==="/auth/v1/user")return route.fulfill({json:user,headers});
   if(url.pathname==="/rest/v1/adp_profiles"){
     expect(url.searchParams.get("id")).toBe("eq."+id);
     if(req.method()==="PATCH"){
       const patch=req.postDataJSON();expect(Object.keys(patch).sort()).toEqual(["address","full_name","updated_at"]);writes++;profile={...profile,...patch};return route.fulfill({json:profile,headers});
     }
     return route.fulfill({json:[profile],headers});
   }
   if(url.pathname==="/rest/v1/adp_security_events")return route.fulfill({json:[],headers});
   return route.abort();
 });
 await page.goto("/profile/details");
 await expect(page.locator("#profile-name")).toHaveValue("Review User");
 await page.locator("#profile-name").fill("Updated User");
 await page.getByRole("button",{name:"Save changes"}).click();
 await expect(page.getByText("Details saved")).toBeVisible();
 expect(writes).toBe(1);
 await page.getByRole("link",{name:"Preferences",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Preferences"})).toBeVisible();
 await page.getByRole("link",{name:"Activity log",exact:true}).click();
 await expect(page.getByText("No matching events")).toBeVisible();
 await page.getByRole("link",{name:"Privacy",exact:true}).click();
 await expect(page.getByRole("button",{name:"Download data"})).toBeVisible();
 await page.getByRole("link",{name:"Overview",exact:true}).click();
 await expect(page.getByText("Updated User").last()).toBeVisible();
});
