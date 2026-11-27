import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.VITE_SUPABASE_URL ?? "";
const serviceKey = process.env.E2E_LOCAL_SERVICE_KEY ?? "";
test.skip(
  !url || !serviceKey,
  "Requires an isolated local Supabase environment.",
);

test("administrator can review the directory and suspend another account", async ({
  page,
}) => {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("Disposable loopback database required");
  }
  const service = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  async function createAccount(role: "SUPER_ADMIN" | "FAMILY_MEMBER") {
    const id = randomUUID();
    const email = "admin-test-" + id + "@example.test";
    const password = "Private!" + randomUUID();
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !data.user)
      throw error ?? new Error("Account creation failed");
    const member = await service
      .from("family_members")
      .insert({ first_name: "Synthetic " + id, status: "HISTORICAL" })
      .select("id")
      .single()
      .throwOnError();
    await service
      .from("profiles")
      .insert({
        id: data.user.id,
        member_id: member.data!.id,
        status: "ACTIVE",
      })
      .throwOnError();
    await service
      .from("user_roles")
      .insert({ user_id: data.user.id, role })
      .throwOnError();
    return { email, password, id: data.user.id };
  }
  const [owner, target] = await Promise.all([
    createAccount("SUPER_ADMIN"),
    createAccount("FAMILY_MEMBER"),
  ]);
  await page.goto("/admin/users");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(owner.email);
  await page.locator("input[name=password]").fill(owner.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "User management" }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill(target.email);
  const row = page.getByRole("row").filter({ hasText: target.email });
  await row.getByRole("button", { name: "Manage" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage account" });
  await dialog.getByLabel("Status").selectOption("SUSPENDED");
  await dialog.getByRole("button", { name: "Confirm account changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toContainText("Suspended");
  const { data } = await service
    .from("profiles")
    .select("status")
    .eq("id", target.id)
    .single()
    .throwOnError();
  expect(data?.status).toBe("SUSPENDED");
});
