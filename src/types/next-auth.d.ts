import type { DefaultSession } from "next-auth";
import type { ExperienceLevel } from "@/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      targetRole?: string;
      experienceLevel?: ExperienceLevel;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    targetRole?: string;
    experienceLevel?: ExperienceLevel;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    targetRole?: string;
    experienceLevel?: ExperienceLevel;
  }
}
