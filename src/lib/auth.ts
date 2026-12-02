import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "@/auth.config";
import { connectDB, getSafeDbErrorSummary } from "@/lib/db";
import { loginSchema } from "@/lib/validators";
import { User } from "@/models/User";
import type { AuthProviderType } from "@/types";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = loginSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        try {
          await connectDB();
        } catch (error) {
          console.error(
            "Credentials authorize DB error:",
            getSafeDbErrorSummary(error)
          );
          return null;
        }

        const user = await User.findOne({ email: parsed.data.email }).select(
          "+passwordHash"
        );
        if (!user || !user.passwordHash) {
          return null;
        }

        const passwordMatches = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );
        if (!passwordMatches) {
          return null;
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          image: user.image,
          targetRole: user.targetRole,
          experienceLevel: user.experienceLevel,
        };
      },
    }),
    // Future OAuth extensibility: add Google / GitHub providers here when enabled
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (!account || account.provider === "credentials") {
        return true;
      }

      // Extensible OAuth user upsert path for future Google/GitHub providers
      if (!user.email) {
        return false;
      }

      await connectDB();
      const provider = account.provider as AuthProviderType;
      const existing = await User.findOne({ email: user.email.toLowerCase() });

      if (!existing) {
        const created = await User.create({
          name: user.name ?? "MockMate User",
          email: user.email.toLowerCase(),
          image: user.image ?? undefined,
          provider,
        });
        user.id = created._id.toString();
      } else {
        user.id = existing._id.toString();
        user.targetRole = existing.targetRole;
        user.experienceLevel = existing.experienceLevel;
      }

      return true;
    },
  },
});
