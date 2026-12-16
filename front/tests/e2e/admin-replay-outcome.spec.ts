import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { runMysql } from "./readmates-e2e-db";

test("관리자는 재처리한 메일만 새로고침 후에도 추적한다", async ({ page }) => {
  const clubId = "00000000-0000-0000-0000-000000000001";
  const event = randomUUID();
  const delivery = randomUUID();
  runMysql(`
    set time_zone = '+00:00';
    insert into notification_event_outbox (
      id, club_id, event_type, aggregate_type, aggregate_id, payload_json, status, kafka_key, attempt_count, dedupe_key
    ) values ('${event}', '${clubId}', 'SESSION_REMINDER_DUE', 'SESSION', uuid(), json_object(), 'FAILED', '${clubId}', 1, '${event}');
    insert into notification_deliveries (
      id, event_id, club_id, recipient_membership_id, channel, status, dedupe_key, attempt_count, last_error
    ) select '${delivery}', '${event}', '${clubId}', id, 'EMAIL', 'DEAD', '${delivery}', 2, 'MAIL_PERMANENT'
      from memberships where club_id = '${clubId}' and role = 'MEMBER' limit 1;
  `);
  try {
    await page.goto("/login");
    await page.getByText("개발 계정으로 로그인").click();
    await page.getByRole("button", { name: "플랫폼 관리자 · OWNER" }).click();
    await page.waitForURL(/\/admin\b/);
    await page.goto(`/admin/notifications?clubId=${clubId}`);
    await page.getByRole("button", { name: "대상 확인" }).click();
    await expect(page.getByText(/대상 1건/)).toBeVisible();
    await page.getByLabel("처리 사유").fill("메일 서비스 복구 확인");
    await page.getByRole("button", { name: "재처리 확정" }).click();
    const receipt = page.getByRole("region", { name: /재처리 결과/ });
    await expect(receipt.getByText(/접수 1건/)).toBeVisible();
    await expect(receipt.getByText("발송 대기")).toBeVisible();
    // Simulate worker completion inside the ephemeral E2E database. No mail transport.
    runMysql(`update notification_deliveries set status = 'SENT', updated_at = utc_timestamp(6) where id = '${delivery}' and status = 'PENDING'`);
    await page.reload();
    await expect(receipt.getByText("발송 완료", { exact: true })).toBeVisible();
    await expect(receipt.getByText("발송 대기")).toHaveCount(0);
    await page.getByRole("button", { name: "결과 닫기" }).click();
    await expect(page).not.toHaveURL(/replay=/);
  } finally {
    runMysql(`
      set @preview = (select preview_id from admin_notification_replay_preview_targets where delivery_id = '${delivery}' limit 1);
      set @audit = (select platform_audit_event_id from admin_notification_replay_confirmations where preview_id = @preview);
      update admin_notification_replay_previews set consumed_at = null, consumed_confirmation_id = null where id = @preview;
      delete from admin_notification_replay_confirmations where preview_id = @preview;
      delete from platform_audit_events where id = @audit;
      delete from admin_notification_replay_previews where id = @preview;
      delete from notification_deliveries where event_id = '${event}';
      delete from notification_event_outbox where id = '${event}';
    `);
  }
});
