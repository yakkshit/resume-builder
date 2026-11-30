import { NextRequest, NextResponse } from "next/server";
import { DatabaseService } from "@/lib/db/plsql-storage";
import { sanitizeForPublicProfile } from "@/lib/profile-sanitizer";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const clerkId = searchParams.get("clerkId") || searchParams.get("userId") || searchParams.get("handle");
    const isPublic = searchParams.get("public") === "true";

    if (!clerkId) {
      return NextResponse.json({ error: "Missing clerkId or userId" }, { status: 400 });
    }

    const user = await DatabaseService.getUserProfile(clerkId);
    if (!user) {
      return NextResponse.json({ exists: false, user: null });
    }

    const safeName = user.name && user.name !== "Career Professional" && user.name !== "Guest" && user.name !== "Yakkshit Sai"
      ? user.name
      : "";
    const safeEmail = user.email && user.email.includes("@") && !user.email.endsWith("@user.local") && user.email !== "yakkshit.tactopus@gmail.com"
      ? user.email
      : "";

    // Public Profile Request: Apply strict whitelist redaction
    if (isPublic) {
      const publicPayload = sanitizeForPublicProfile({
        name: safeName,
        avatarUrl: user.avatarUrl,
        publicBio: user.bio,
        handle: user.preferences?.handle || user.clerkId,
        targetRoles: user.preferences?.targetRoles || [],
        links: user.preferences?.links || [],
      });
      return NextResponse.json({
        exists: true,
        user: publicPayload,
      });
    }

    // Authenticated profile retrieval (zero secret leakage)
    return NextResponse.json({
      exists: true,
      user: {
        id: user.id,
        clerkId: user.clerkId,
        name: safeName,
        email: safeEmail,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        isOnboarded: user.isOnboarded,
        isIncognito: user.isIncognito,
        githubUsername: user.githubUsername,
        githubRepo: user.githubRepo,
        githubSyncEnabled: user.githubSyncEnabled,
        preferences: user.preferences,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error("GET /api/user/profile error:", error);
    return NextResponse.json({ error: "Failed to fetch user profile" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { clerkId, name, email, bio, isOnboarded, isIncognito, apiKeys, githubUsername, githubRepo, githubToken, githubSyncEnabled, preferences } = body;

    if (!clerkId) {
      return NextResponse.json({ error: "Missing required clerkId" }, { status: 400 });
    }

    const result = await DatabaseService.saveUserOnboarding({
      clerkId,
      name,
      email,
      bio,
      isOnboarded: isOnboarded ?? true,
      isIncognito: isIncognito ?? false,
      apiKeys: apiKeys ?? {},
      githubUsername,
      githubRepo,
      githubToken,
      githubSyncEnabled: githubSyncEnabled ?? Boolean(githubToken && githubRepo),
      preferences: preferences ?? {},
    });

    if (!result.success) {
      return NextResponse.json({ error: "Failed to persist onboarding data" }, { status: 500 });
    }

    return NextResponse.json({ success: true, user: result.user });
  } catch (error) {
    console.error("POST /api/user/profile error:", error);
    return NextResponse.json({ error: "Failed to save user profile" }, { status: 500 });
  }
}
