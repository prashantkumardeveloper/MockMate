import type { NextAuthConfig } from "next-auth";
import type { ExperienceLevel } from "@/types";

/**
 * Edge/Proxy-safe Auth.js configuration (no database or Node-only imports).
 * Providers are attached in src/lib/auth.ts so proxy.ts stays lightweight.
 */
export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  providers: [],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.targetRole = user.targetRole;
        token.experienceLevel = user.experienceLevel;
      }

      if (trigger === "update" && session) {
        if (typeof session.name === "string") {
          token.name = session.name;
        }
        if (typeof session.targetRole === "string") {
          token.targetRole = session.targetRole;
        }
        if (typeof session.experienceLevel === "string") {
          token.experienceLevel = session.experienceLevel as ExperienceLevel;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id;
        session.user.targetRole = token.targetRole;
        session.user.experienceLevel = token.experienceLevel;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
