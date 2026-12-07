# SOLARIX Global

A mobile-friendly product catalogue with WhatsApp inquiries and a private admin area.

## Required Vercel environment variables

- `ADMIN_PASSWORD`: a long, unique admin password.
- `SESSION_SECRET`: a random secret string (at least 32 characters).
- `GITHUB_TOKEN`: a fine-grained GitHub token limited to this repository with Contents read/write access.

The API uses the GitHub repository as the product catalogue store. Keep the token only in Vercel server-side environment variables; never put it in browser code. After setting variables, redeploy the project.

Admin login: open the footer link on the website. Product image uploads are stored in the catalogue JSON; use compressed images under 2.5 MB.

Product specifications and compliance claims must be verified before publication.
