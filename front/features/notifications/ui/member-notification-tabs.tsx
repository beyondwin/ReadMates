export function MemberNotificationTabs({
  active,
  basePath,
}: {
  active: "inbox" | "settings";
  basePath: string;
}) {
  return (
    <nav className="nr-notification-route" aria-label="알림 보기">
      {active === "inbox" ? (
        <>
          <h2>최근 소식</h2>
          <a href={`${basePath}/notifications/settings`}>알림 설정 <span aria-hidden="true">→</span></a>
        </>
      ) : (
        <a href={`${basePath}/notifications`}>받은 알림 <span aria-hidden="true">→</span></a>
      )}
    </nav>
  );
}
