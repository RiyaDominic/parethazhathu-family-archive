# Architecture and decisions

The archive uses Vite and React on Vercel. Supabase hosts Auth, PostgreSQL, private Storage, Edge Functions and scheduled database jobs. The browser receives the public project key. Cron and privileged functions have separate server-only secrets. Email goes through Resend.

## Person, account and relationship

```mermaid
erDiagram
 FAMILY_MEMBERS ||--o| PROFILES : "linked account"
 PROFILES ||--|| USER_ROLES : "assigned role"
 FAMILY_MEMBERS ||--o{ RELATIONSHIPS : "participant A"
 FAMILY_MEMBERS ||--o{ RELATIONSHIPS : "participant B"
 FAMILY_MEMBERS ||--o{ FAMILY_INVITATIONS : "reserved profile"
 PROFILES ||--o{ NOTIFICATIONS : receives
 NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : tracks
 FAMILY_MEMBERS ||--o{ MEMBER_PHOTOS : pictured
```

A historical profile can remain incomplete. A root is explicitly designated. A union is a visual grouping, and a spouse is never assumed to be a child's parent. Branch traversal uses explicit anchors and recorded descent.

## Account lifecycle

```mermaid
flowchart TD
 A["Admin selects an existing person"] --> B{"Authorized role?"}
 B -->|Yes| C["Reserve profile and email an expiring token"]
 B -->|No| D["Deny and leave records unchanged"]
 C --> E{"Valid token and identity?"}
 E -->|Yes| F["Link profile and assign reserved role"]
 E -->|No| G["Reject expired or revoked invite"]
 F --> H["Apply active-account policies on every data request"]
```

## Tree data flow

```mermaid
flowchart TD
 A["Recorded people and relationships"] --> B["PostgreSQL visibility and privacy projection"]
 B --> C["Scope by root, branch or person"]
 C --> D["Visible people and recorded links"]
 D --> E["ELK layout and React Flow canvas"]
 D --> F["Keyboard-accessible outline"]
```

## Implementation choices

- Family administrators can invite family members. Super administrators assign administrative roles.
- Private profiles, hidden birthdays and restricted minors are filtered on the server, including reminder eligibility. Unknown ages use conservative disclosure.
- Use the supplied Latin family name as the authority. Confirm its Malayalam spelling with the family before launch.
- The public sign-in photograph is an illustration of archive objects. Upload an actual family photograph for the private home page after setup.
- The public language preference is local to the device. Authenticated language preferences are stored in the database. Host fonts with the app so a third-party font service receives no requests.
- First super administrator creation is a deployment operation. There is no public enrollment route or default account.
- Schedule daily reminders at 01:30 UTC. Compute calendar eligibility in Asia/Kolkata. The default non-leap-year observation for February 29 is February 28.
- Keep dev-only fixtures separate from migrations. A new production archive starts without people, relationships, addresses or photographs.
