import { describe, expect, it } from "vitest";
import { authFeedback } from "./auth-feedback";
describe("authentication feedback", () => {
  it("does not reveal account existence or provider errors", () => {
    expect(authFeedback({ message: "User not found" }, "en", "code")).toBe(authFeedback({ message: "Internal provider details" }, "en", "code"));
    expect(authFeedback({ message: "secret" }, "ar")).not.toContain("secret");
  });
  it("localizes rate-limit, phone and connection failures", () => {
    expect(authFeedback({ status: 429 }, "en")).toContain("wait");
    expect(authFeedback({ code: "over_sms_send_rate_limit" }, "ar")).toContain("انتظر");
    expect(authFeedback({ name: "InvalidPhoneError" }, "en")).toContain("international");
    expect(authFeedback({ name: "TypeError" }, "en")).toContain("Connection");
  });
});
