# Security policy

Use [GitHub private vulnerability reporting](https://github.com/Me-cha/Sonora/security/advisories/new)
for security issues. Include the affected version or commit, the impact, and enough
information to reproduce the issue with sample data. Use the public issue tracker
for ordinary bugs.

Sonora is designed for local use by one operator. It has no login. If you use a
Twilio tunnel, expose only the media stream route needed for that integration.
Keep provider keys in `backend/.env`. Remove secrets, phone numbers, and private
conversation data from reports and attachments.
