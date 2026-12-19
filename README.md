# DevTrack

DevTrack is a MERN task and project workspace application built with React/Vite, Express, MongoDB/Mongoose, and optional private AWS S3 attachment storage.

## Prerequisites

- Node.js 20 or newer
- npm
- MongoDB running locally or a MongoDB connection string
- Optional AWS credentials and an S3 bucket for S3 attachments

## Setup

1. Install dependencies:

   ```bash
   cd server
   npm install
   cd ../client
   npm install
   ```

2. Create `server/.env` from `server/.env.example` and configure a local MongoDB URI and JWT secret. The JWT secret should be at least 32 characters.

3. Start MongoDB, then run the backend:

   ```bash
   cd server
   npm start
   ```

4. In another terminal, start the frontend:

   ```bash
   cd client
   npm run dev
   ```

The frontend is available at `http://localhost:5173` and the API at `http://localhost:5000/api`.

## Environment variables

```dotenv
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/devtrack
JWT_SECRET=replace-with-a-random-secret-of-atleast-32-characters
NODE_ENV=development
ATTACHMENT_STORAGE=local
AWS_REGION=ap-south-1
AWS_S3_BUCKET=your-bucket-name
AI_PROVIDER=mock
AI_AWS_REGION=ap-south-1
BEDROCK_INFERENCE_PROFILE_ID=apac.amazon.nova-lite-v1:0
```

`ATTACHMENT_STORAGE` supports `local` and `s3`. Local is the development default. AWS credentials must be provided outside source control through the AWS SDK default credential provider chain (for example an environment/profile configuration or workload role). Do not add AWS access keys or secrets to `.env.example` or application source.

`AI_PROVIDER=mock` enables clearly labeled local demo responses and is rejected in production. Set `AI_PROVIDER=bedrock` only after Bedrock account/model access is available. `AI_AWS_REGION` should match the Bedrock region that provides the configured inference profile. The default profile is `apac.amazon.nova-lite-v1:0`.

## S3 activation

1. Create or select a private bucket in `ap-south-1`.
2. Enable all S3 Block Public Access settings.
3. Configure the runtime IAM principal with only `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` for `arn:aws:s3:::<bucket>/attachments/*`.
4. Set `ATTACHMENT_STORAGE=s3`, `AWS_REGION=ap-south-1`, and `AWS_S3_BUCKET=<bucket>` in `server/.env`.
5. Configure AWS credentials for the backend runtime through the SDK credential provider chain.
6. Restart the backend and verify with an authenticated DevTrack upload/download/delete flow.

Existing attachments are recorded with their storage provider. Switching to S3 does not migrate or delete existing local attachments.

## Tests and validation

```bash
cd server
npm test

cd ../client
npm run lint
npm run build
```

Database-backed integration tests require `TEST_MONGODB_URI` to point to an isolated MongoDB database. Never run integration tests against production data.

## Git safety

Do not commit `server/.env`, AWS credentials/configuration containing secrets, MongoDB dumps, `server/private-storage/`, dependencies, build output, or other generated data. Review `git status` and `git diff` before submission.
