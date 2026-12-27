# Cadence (Personal Health Manager) — Browser edition

A mobile-friendly wellness planner with onboarding, daily check-ins, personalised plans, chat, breaks, workouts, meditation, calendar file import, and weekly insights.

## Run locally

Install Node.js 22, open a terminal in this folder, and run npm start. Open http://localhost:3001. There are no database services or packages to install. Run npm test to check the browser workflow.

## Publish on Vercel

1. Extract the ZIP. Upload the CONTENTS of this folder to a new GitHub repository, keeping the public and api folders intact. Include package.json and vercel.json at the repository root. Do not upload a ZIP in place of the files.
2. In Vercel choose Add New, Project, and import that repository. Choose Other if asked for a preset and use the repository root.
3. Click Deploy. No Neon project or environment variables are required for the standard planner.
4. Open the deployment URL and complete onboarding. Refresh to check that your plan stays saved.

## Optional live AI

The default is a clearly labelled local, rule-based planner and assistant. To try live AI on a private demo deployment, set CADENCE_AI_ENABLED=true and OPENAI_API_KEY to your own key in Vercel Environment Variables, then redeploy. OPENAI_MODEL is optional. In Cadence, enable AI sharing in Profile & settings. Relevant routine details, check-ins and chat messages are sent to OpenAI only when sharing is enabled and the AI service is configured. API use can incur charges. Do not share keys or put them in GitHub.

The optional AI endpoint has no account system or durable usage limits. Keep it disabled on publicly accessible deployments until those controls are added.

## Data and limitations

Data is saved in this browser on this device. It does not sync across devices. Clearing browser site data can remove the workspace. Export a copy in Profile & settings. Browser reminders run while the page is open. Calendar import is a manual snapshot of busy times. This is a general wellness demo, not medical advice or a production health-record system. Use fictional information for demonstrations.