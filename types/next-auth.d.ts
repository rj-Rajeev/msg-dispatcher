import { type DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "ADMIN" | "USER";
      organizationId: string;
    } & DefaultSession["user"];
  }

  interface User {
    role: "ADMIN" | "USER";
    organizationId: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "ADMIN" | "USER";
    organizationId?: string;
  }
}
