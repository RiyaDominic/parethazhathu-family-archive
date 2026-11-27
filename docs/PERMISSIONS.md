# Archive permissions

An account represents a sign-in identity. A genealogy record may exist for years without a linked account. The intended limits below apply to direct requests as well as navigation.

| Action | Anonymous / pending / suspended | Family member | Family administrator | Super administrator |
| --- | --- | --- | --- | --- |
| Sign in, recover password, accept own valid invitation | Yes | Yes | Yes | Yes |
| Read approved, visible archive content | No | Yes, with privacy masking | Yes | Yes |
| Read a restricted minor’s profile | No | First name and permitted photo only | Yes | Yes |
| Change own language / notification preferences | No | Yes | Yes | Yes |
| Suggest a correction | No | Yes | Yes | Yes |
| Edit official people, relationships, branches, history, media | No | No | Yes | Yes |
| Review correction requests | No | No | Yes | Yes |
| Invite an existing person as a member | No | No | Yes | Yes |
| Grant administrative roles | No | No | No | Other accounts only |
| Read audit logs | No | No | Yes | Yes |
| Change archive-wide settings or manage accounts | No | No | No | Yes |
| Edit or remove audit records in the application | No | No | No | No |
| Remove the last active super administrator | No | No | No | No |

Administrators must verify a family source before entering a relationship or marking dates exact. Tree edges, calendar dates, downloadable media and notifications require the same visibility rules as the corresponding person. Include a direct API check using a member session in each pre-launch privacy review.
