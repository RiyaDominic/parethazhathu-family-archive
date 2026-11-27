import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, createHash } from "node:crypto";

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.E2E_LOCAL_SERVICE_KEY;
test.skip(
  !key || !url,
  "Authenticated checks require disposable local Supabase and E2E_LOCAL_SERVICE_KEY.",
);
function localService() {
  if (
    !url ||
    !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
    !key
  )
    throw new Error(
      "Use a disposable, loopback-only Supabase project for E2E.",
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function suffix() {
  return randomBytes(8).toString("hex");
}
async function person(label: string, root = true) {
  const { data, error } = await localService()
    .from("family_members")
    .insert({ first_name: label, status: "HISTORICAL", is_root_ancestor: root })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}
async function account(status = "ACTIVE", role = "FAMILY_MEMBER") {
  const service = localService(),
    email = `synthetic-${suffix()}@example.test`,
    password = suffix() + suffix();
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("Auth user missing");
  const uid = data.user.id,
    display = "Fixture " + suffix(),
    member_id = await person(display);
  await service
    .from("profiles")
    .insert({ id: uid, member_id, status })
    .throwOnError();
  await service
    .from("user_roles")
    .insert({ user_id: uid, role })
    .throwOnError();
  return { email, password, uid, member_id, display };
}
async function login(page: Page, who: { email: string; password: string }) {
  await page.locator("input[name=email]").fill(who.email);
  await page.locator("input[name=password]").fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
test("member follows a guarded link, finds a person, opens the outline and signs out", async ({
  page,
}) => {
  const who = await account();
  const descendants = await Promise.all(
    ["Child", "Grandchild", "Great grandchild"].map(async (label) => {
      const display = label + " " + suffix();
      return { display, id: await person(display, false) };
    }),
  );
  const chain = [who.member_id, ...descendants.map((record) => record.id)];
  await localService()
    .from("relationships")
    .insert(
      chain.slice(1).map((id, index) => ({
        relationship_type: "PARENT_CHILD",
        parent_id: chain[index],
        child_id: id,
        parent_kind: "UNKNOWN",
      })),
    )
    .throwOnError();
  await page.goto("/tree");
  await expect(page).toHaveURL(/\/login$/);
  await login(page, who);
  await expect(page).toHaveURL(/\/tree$/);
  await page.getByLabel("Find a person").fill(who.display);
  await page.getByRole("link", { name: who.display, exact: true }).click();
  await page
    .getByRole("combobox", { name: "View", exact: true })
    .selectOption("list");
  await expect(
    page.getByRole("button", { name: who.display, exact: true }),
  ).toBeVisible();
  const grandchild = page.getByRole("button", {
    name: descendants[1].display,
    exact: true,
  });
  const greatGrandchild = page.getByRole("button", {
    name: descendants[2].display,
    exact: true,
  });
  await expect(grandchild).toBeVisible();
  await expect(greatGrandchild).toHaveCount(0);
  await grandchild.click();
  await page.getByRole("button", { name: "Expand descendants" }).click();
  await expect(greatGrandchild).toBeVisible();
  await page.getByRole("button", { name: "Collapse descendants" }).click();
  await expect(greatGrandchild).toHaveCount(0);
  await page.getByLabel("Highlight relatives").selectOption("ancestors");
  await page
    .getByRole("combobox", { name: "View", exact: true })
    .selectOption("tree");
  await expect(
    page.getByRole("group", { name: who.display, exact: true }),
  ).toBeVisible();
  const logout = page.getByRole("button", { name: "Sign out" });
  if (!(await logout.first().isVisible())) {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
  }
  await logout.first().click();
  await expect(page).toHaveURL(/\/login$/);
});
test("suspended account cannot enter the archive", async ({ page }) => {
  const who = await account("SUSPENDED");
  await page.goto("/login");
  await login(page, who);
  await expect(
    page.getByText(/awaiting approval or is suspended/),
  ).toBeVisible();
  await page.goto("/members");
  await expect(page).toHaveURL(/\/login$/);
});
test("forgot password displays a generic acknowledgement", async ({ page }) => {
  const who = await account();
  await page.goto("/forgot-password");
  await page.locator("input[name=email]").fill(who.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/If your email is eligible/)).toBeVisible();
});
test("single-use invitation activates the linked profile", async ({ page }) => {
  const service = localService(),
    token = randomBytes(32).toString("hex");
  const email = "invited-" + suffix() + "@example.test",
    password = suffix() + suffix(),
    member_id = await person("Invite fixture " + suffix());
  const issuer = await account("ACTIVE", "FAMILY_ADMIN");
  await service
    .rpc("manage_invitation", {
      actor_id: issuer.uid,
      operation: "send",
      target_email: email,
      target_member: member_id,
      target_role: "FAMILY_MEMBER",
      target_id: null,
      new_hash: createHash("sha256").update(token).digest("hex"),
    })
    .throwOnError();
  await page.goto("/accept-invite#" + new URLSearchParams({ token, email }));
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(page).toHaveURL("http://127.0.0.1:5173/");
  const { data } = await service
    .from("profiles")
    .select("status")
    .eq("member_id", member_id)
    .single()
    .throwOnError();
  expect(data?.status).toBe("ACTIVE");
  const { data: invite } = await service
    .from("family_invitations")
    .select("status")
    .eq("member_id", member_id)
    .single()
    .throwOnError();
  expect(invite?.status).toBe("ACCEPTED");
});

test("member changes notification preferences and sees the persisted setting", async ({
  page,
}) => {
  const who = await account();
  await page.goto("/settings");
  await login(page, who);
  const birthday = page.getByRole("checkbox", { name: "Birthday emails" });
  await expect(birthday).toBeChecked();
  await birthday.uncheck();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Preferences saved.")).toBeVisible();
  await page.reload();
  await expect(birthday).not.toBeChecked();
});

test("administrator records a person and three explicitly chosen relationships", async ({
  page,
}) => {
  const who = await account("ACTIVE", "FAMILY_ADMIN"),
    root = "Genealogy fixture " + suffix();
  await page.goto("/members");
  await login(page, who);
  await page.getByText("Add a member", { exact: true }).click();
  await page.locator("input[name=first_name]").fill(root);
  await page.getByRole("button", { name: "Save member" }).click();
  await expect(page).toHaveURL(/\/members\/[\w-]+$/);
  const member = page.url().split("/").pop()!;
  await page.getByText("Add a family connection", { exact: true }).click();
  for (const kind of ["PARENT", "SPOUSE", "CHILD"]) {
    const relative = "Relative " + suffix();
    await page.getByLabel("Relationship to this person").selectOption(kind);
    await page.getByLabel("Record to link").selectOption("new");
    await page.getByLabel("Recorded name for new person").fill(relative);
    const saved = page.waitForResponse(
      (res) =>
        res.url().includes("/rpc/add_family_connection") &&
        res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save connection" }).click();
    expect((await saved).ok()).toBeTruthy();
  }
  const { count } = await localService()
    .from("relationships")
    .select("id", { count: "exact", head: true })
    .or(
      `parent_id.eq.${member},child_id.eq.${member},spouse_a_id.eq.${member},spouse_b_id.eq.${member}`,
    )
    .throwOnError();
  expect(count).toBe(3);
});

test("administrator uploads a photo and rejects invalid files", async ({
  page,
}) => {
  const who = await account("ACTIVE", "FAMILY_ADMIN");
  await page.goto("/gallery");
  await login(page, who);
  await page.getByText("Add files", { exact: true }).click();
  const file = page.locator("input[type=file]");
  const form = page.locator("form").filter({ has: file });
  const upload = () =>
    form
      .getByRole("button", { name: /^(Upload|Retry remaining files)$/ })
      .click();
  for (const bad of [
    {
      name: "text.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("incorrect format"),
    },
    {
      name: "oversize.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    },
  ]) {
    await file.setInputFiles(bad);
    await upload();
    await expect(form.getByRole("status")).toContainText(/stopped|size|type/i);
  }
  const caption = "Synthetic square " + suffix();
  await form.locator("input[name=en]").fill(caption);
  // Deterministic 2×2 pixel PNG, containing neither a real photograph nor person.
  const square = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGO0iXJjYGBgYmBgYGBgAAAKcADgD/+2qQAAAABJRU5ErkJggg==",
    "base64",
  );
  await file.setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: square,
  });
  await upload();
  await expect(form.getByRole("status")).toContainText("Upload complete.");
  const { data } = await localService()
    .from("family_gallery")
    .select("id")
    .eq("caption_en", caption)
    .single()
    .throwOnError();
  expect(data?.id).toBeTruthy();
  const thumb = page.getByRole("img", { name: caption, exact: true }).first();
  await expect(thumb).toBeVisible();
  await expect
    .poll(() => thumb.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(2);
  await thumb.click();
  const original = page
    .getByRole("dialog")
    .getByRole("img", { name: caption, exact: true });
  await expect(original).toBeVisible();
  const signed = await original.getAttribute("src");
  expect(signed).toContain("/storage/v1/object/sign/");
  const response = await page.request.get(signed!);
  expect(response.ok()).toBe(true);
  const bytes = await response.body();
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
  await page.getByRole("button", { name: "Close", exact: true }).click();
});

test("a recovery link changes the password and the replacement signs in", async ({
  page,
}) => {
  const who = await account();
  const recovery = await localService().auth.admin.generateLink({
    type: "recovery",
    email: who.email,
    options: { redirectTo: "http://127.0.0.1:5173/reset-password" },
  });
  if (recovery.error) throw recovery.error;
  const link = new URL(recovery.data.properties.action_link);
  // A local gateway and Docker may advertise different host aliases.
  const verify = new URL("/auth/v1/verify", url);
  verify.search = link.search;
  verify.searchParams.set(
    "redirect_to",
    "http://127.0.0.1:5173/reset-password",
  );
  await page.goto(verify.href);
  const replacement = "Reset!" + suffix() + suffix();
  await page.locator("input[name=password]").fill(replacement);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(
    page.getByText("Password updated. You can sign in now."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await login(page, { email: who.email, password: replacement });
  await expect(page).toHaveURL("http://127.0.0.1:5173/");
});
