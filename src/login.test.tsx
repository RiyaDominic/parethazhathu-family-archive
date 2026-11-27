// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "./i18n";
import Auth from "./Auth";

afterEach(cleanup);
describe("invitation-only login", () => {
  it("identifies both missing credentials before requesting a session", async () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Auth />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeTruthy();
    expect(await screen.findByText("Enter your password.")).toBeTruthy();
    expect(screen.queryByText(/sign up/i)).toBeNull();
  });
  it("exposes a labelled password visibility control", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <Auth />
      </MemoryRouter>,
    );
    const input = container.querySelector("input[name=password]");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input?.getAttribute("type")).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input?.getAttribute("type")).toBe("password");
  });
});
