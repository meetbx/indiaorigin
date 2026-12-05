"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

async function getAuthenticatedUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const sessionUser = session?.user as
    | { id?: string; email?: string | null; phone?: string | null }
    | undefined;

  if (!sessionUser) return null;
  if (sessionUser.id) return sessionUser.id;

  if (sessionUser.email || sessionUser.phone) {
    const user = await prisma.user.findUnique({
      where: sessionUser.email
        ? { email: sessionUser.email }
        : { phone: sessionUser.phone! },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  return null;
}

export async function saveSearchQuery(query: string) {
  const trimmed = query?.trim();
  if (!trimmed) return;

  const userId = await getAuthenticatedUserId();
  if (!userId) return;

  // Prevent duplicate entries
  await prisma.searchHistory.deleteMany({
    where: {
      userId,
      query: trimmed,
    },
  });

  await prisma.searchHistory.create({
    data: {
      userId,
      query: trimmed,
    },
  });

  revalidatePath("/search");
}

export async function deleteSearchQuery(id: string) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return;

  await prisma.searchHistory.deleteMany({
    where: { id, userId },
  });

  revalidatePath("/search");
}

export async function clearAllSearchHistory() {
  const userId = await getAuthenticatedUserId();
  if (!userId) return;

  await prisma.searchHistory.deleteMany({
    where: { userId },
  });

  revalidatePath("/search");
}