export const READMATES_NAV_LABELS = {
  public: {
    intro: "홈",
    club: "클럽 소개",
    publicRecords: "공개 기록",
    login: "로그인",
    appEntry: "멤버 화면",
  },
  member: {
    home: "홈",
    currentSession: "이번 모임",
    clubNotes: "클럽 노트",
    archive: "모임 기록",
    notifications: "알림",
    mySpace: "내 공간",
  },
  host: {
    operations: "운영",
    sessionEditor: "모임 정보",
    sessionRecords: "모임 기록",
    notifications: "알림 발송",
    invitations: "멤버 초대",
    memberApproval: "멤버 승인",
  },
} as const;

export const READMATES_WORKSPACE_LABELS = {
  hostWorkspace: "호스트 화면",
  memberWorkspace: "멤버 화면",
  memberWorkspaceReturn: "멤버 화면으로",
} as const;

export const READMATES_MOBILE_TAB_LABELS = {
  hostToday: "모임 운영",
  hostSession: "회차",
  hostSessionPending: "확인 중",
  hostNotifications: "알림",
  hostMembers: "멤버",
  hostRecords: "마감·기록",
} as const;

export const READMATES_PRIMARY_NAV_LABELS = {
  member: {
    today: "홈",
    current: "이번 모임",
    notes: "노트",
    records: "모임 기록",
    mySpace: "내 공간",
  },
  host: {
    today: "모임 운영",
    session: "회차",
    members: "멤버",
    records: "마감·기록",
  },
} as const;
