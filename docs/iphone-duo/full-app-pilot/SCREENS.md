# Visual refresh 2026 — screen inventory (full-app pilot)

Source: `APP_VIEW_PATHS` in src/appPaths.ts (copy of `pathByView` in App.tsx). Captured with the demo sandbox (`DATA_MODE=demo`, `POST /api/auth/demo`, default role «عرض المدير — كل الشاشات», which opens every screen). No Firestore.

Sizes: desktop 1440×900, mobile 390×844, Duo book 951×585. Screenshots kept outside the repo in `/home/user/redesign-shots/full/{before,after}/<view>-<size>.png`; Duo proof for four screens in docs/iphone-duo/full-app-pilot/.

| View | Path | h-scroll (d/m/duo) after | Console errors after | Notes |
|---|---|---|---|---|
| login | / | none | none | public sign-in (PR #679) |
| dashboard | /Home/Index | no/no/no | 0 |  |
| terms | /AdTerm/Index | no/no/no | 0 |  |
| colleges | /AdCollege/Index | no/no/no | 0 |  |
| sections | /AdSection/Index | no/no/no | 0 |  |
| instructors | /AdInstructor/Index | no/no/no | 0 |  |
| courses | /AdCourse/Index | no/no/no | 0 |  |
| schedules | /FSchedule/Index | no/no/no | 0 |  |
| departmentSchedule | /FSchedule/DepartmentSchedule | no/no/no | 0 |  |
| termFilm | /FSchedule/TermFilm | no/no/no | 0 |  |
| deptFingerprint | /FSchedule/Fingerprint | no/no/no | 0 |  |
| scheduleCopy | /FSchedule/CopySchedule | no/no/no | 0 |  |
| copyTerm | /FSchedule/CopySchedule | — | — | alias of scheduleCopy, same screen |
| intelligence | /Schedule/Intelligence | no/no/no | 0 |  |
| searchInstructor | /FSchedule/InstructorReport | no/no/no | 0 |  |
| searchRoom | /FSchedule/RoomReport | no/no/no | 0 |  |
| searchTime | /FSchedule/TimeReport | no/no/no | 0 |  |
| searchRoomTime | /FSchedule/RoomTimeReport | no/no/no | 0 |  |
| searchAdvanced | /FSchedule/MainReport | no/no/no | 0 |  |
| reportDepartment | /FSchedule/MainScheduleReport | no/no/no | 0 |  |
| reportInstructor | /FSchedule/InstructorReportRPT | no/no/no | 0 |  |
| reportRoom | /FSchedule/RoomReportRPT | no/no/no | 0 |  |
| reportTime | /FSchedule/TimeReportRPT | no/no/no | 0 |  |
| reportRoomTime | /FSchedule/RoomTimeReportRPT | no/no/no | 0 |  |
| users | /SystemUser/Index | no/no/no | 0 |  |
| seats | /SystemUser/Seats | no/no/no | 0 |  |
| permissions | /FormSecurity/Index | no/no/no | 0 |  |
| scopes | /AdCollegeUserAssign/Index | no/no/no | 0 |  |
| audit | /System/AuditLog | no/no/no | 0 |  |
| roomSetup | /System/LocationSetup | no/no/no | 0 |  |
| sectionHours | /System/SectionHours | no/no/no | 0 |  |
| teachingLoad | /System/TeachingLoad | no/no/no | 0 |  |
| backup | /System/Backup | no/no/no | 0 |  |
| health | /System/Health | no/no/no | 0 |  |
| scheduleChanges | /FSchedule/Changes | no/no/no | 0 |  |
| instructorRequests | /FSchedule/InstructorRequests | no/no/no | 0 |  |
| studentRegistration | /FSchedule/StudentRegistration | no/no/no | 0 |  |
| planReview | /FSchedule/PlanReview | no/no/no | 0 |  |
| simulation | /FSchedule/Rehearsal | no/no/no | 3 | 409 from demo API (pre-existing, same before) |
| timeMachine | /FSchedule/TimeMachine | no/no/no | 0 |  |
| audience | /System/Audience | no/no/no | 0 |  |
| ads | /System/Ads | no/no/no | 0 |  |
| about | /Public/Aboutus | no/no/no | 0 |  |

## Not covered by the React shell layer

Server-rendered token pages (`/r/:token`, `/s/:token`, `/t/:token`, `/d/:token`, `/b/:token`, `/me`, `/q/:token`, `/m/:token`, `/verify/:vid`), `/landing/`, the presentation deck and privacy page are separate HTML outside `src/index.css`; they were not restyled in this pilot.

Role views (department head, advisor, registrar, teacher, student via demo «جرّب كطالب/كأستاذ») reuse the same screens and primitives; they were not captured separately.
