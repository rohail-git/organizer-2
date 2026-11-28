"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const AUTH_COOKIE_NAME = "auth_session";
const VALID_PASSWORD = process.env.APP_PASSWORD;

export async function verifyAuth(): Promise<boolean> {
  if (!VALID_PASSWORD) {
    console.warn("APP_PASSWORD not set — auth disabled");
    return true;
  }

  const cookieStore = await cookies();
  const session = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  
  return session === VALID_PASSWORD;
}

export async function requireAuth(): Promise<void> {
  const authenticated = await verifyAuth();
  if (!authenticated) {
    redirect("/login");
  }
}

export async function loginAction(password: string): Promise<{ success: boolean; error?: string }> {
  if (!VALID_PASSWORD) {
    return { success: false, error: "Auth not configured" };
  }
  
  if (password === VALID_PASSWORD) {
    const cookieStore = await cookies();
    cookieStore.set(AUTH_COOKIE_NAME, password, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });
    return { success: true };
  }
  
  return { success: false, error: "Invalid password" };
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
  redirect("/login");
}