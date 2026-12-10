ALTER TABLE "users" ADD COLUMN "allowedProfiles" "ViewProfile"[] NOT NULL DEFAULT ARRAY['FINOPS']::"ViewProfile"[];
UPDATE "users" SET "allowedProfiles" = ARRAY["profile"];
UPDATE "users" SET "allowedProfiles" = ARRAY['EXECUTIVE','FINOPS','ENGINEERING']::"ViewProfile"[] WHERE "role" = 'ADMIN';
