import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
import { writeAudit } from "../_shared/audit.ts";

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://tasty-tables-now.lovable.app",
  "https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app",
  "http://localhost:8080",
  "http://localhost:3000",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:3000",
]);

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/[a-z0-9-]+\.lovable\.app$/i,
  /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/i,
  /^https:\/\/[a-z0-9-]+--[a-f0-9-]+\.lovable\.app$/i,
];

type ApiResponse = {
  success: boolean;
  error?: string;
  message?: string;
  users?: unknown[];
  total?: number;
  user?: {
    id: string;
    email: string | null;
    requires_password_setup?: boolean;
    invited_by_super_admin?: boolean;
  };
};

function getAllowedOrigin(origin: string | null) {
  if (!origin) return null;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return origin;
  return ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin)) ? origin : null;
}

function json(req: Request, status: number, payload: ApiResponse) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getCorsHeaders(req),
      "Content-Type": "application/json",
    },
  });
}

async function verifySuperAdmin(authHeader: string) {
  const anonClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );

  const token = authHeader.replace("Bearer ", "").trim();
  if (!token) {
    return { userId: null, error: "Sessão inválida", status: 401 };
  }

  const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
  if (claimsError || !claimsData?.claims?.sub) {
    return { userId: null, error: "Sessão expirada ou inválida", status: 401 };
  }

  const userId = claimsData.claims.sub;
  const { data: hasRole, error: roleError } = await anonClient.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });

  if (roleError) {
    return { userId: null, error: "Não foi possível validar as permissões", status: 500 };
  }

  if (!hasRole) {
    return { userId: null, error: "Acesso permitido apenas para super admins", status: 403 };
  }

  return { userId, error: null, status: 200 };
}

async function getAuthenticatedUser(authHeader: string) {
  const anonClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );

  const token = authHeader.replace("Bearer ", "").trim();
  if (!token) {
    return { userId: null, user: null, error: "Sessão inválida", status: 401 };
  }

  const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
  if (claimsError || !claimsData?.claims?.sub) {
    return { userId: null, user: null, error: "Sessão expirada ou inválida", status: 401 };
  }

  const { data: authUser, error: userError } = await anonClient.auth.getUser(token);
  if (userError || !authUser.user) {
    return { userId: null, user: null, error: "Não foi possível carregar a sessão atual", status: 401 };
  }

  return { userId: claimsData.claims.sub, user: authUser.user, error: null, status: 200 };
}

function getServiceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
}

function parseInteger(value: string | null, fallback: number) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeCreateError(message: string) {
  const lower = message.toLowerCase();

  if (lower.includes("already registered") || lower.includes("already been registered") || lower.includes("already exists")) {
    return { error: "email_already_exists", message: "Já existe um usuário com esse email." };
  }

  if (lower.includes("password") && (lower.includes("weak") || lower.includes("6"))) {
    return { error: "invalid_password", message: "A senha precisa ter pelo menos 6 caracteres." };
  }

  return { error: "create_user_failed", message: "Não foi possível criar o usuário agora." };
}

async function ensureProfileAndAdminRole(
  serviceClient: ReturnType<typeof getServiceClient>,
  userId: string,
  fullName: string,
  metadataOverrides?: Record<string, unknown>,
) {
  const { data: profile } = await serviceClient
    .from("profiles")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile) {
    const { error: profileError } = await serviceClient
      .from("profiles")
      .insert({ user_id: userId, full_name: fullName || null });

    if (profileError) {
      throw new Error("Não foi possível preparar o perfil inicial do usuário.");
    }
  }

  const { data: adminRole } = await serviceClient
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  if (!adminRole) {
    const { error: roleError } = await serviceClient
      .from("user_roles")
      .insert({ user_id: userId, role: "admin" });

    if (roleError) {
      throw new Error("Não foi possível liberar o acesso administrativo do usuário.");
    }
  }

  const { data: existingUserData, error: existingUserError } = await serviceClient.auth.admin.getUserById(userId);

  if (existingUserError || !existingUserData.user) {
    throw new Error("Não foi possível carregar os dados da conta para concluir o acesso administrativo.");
  }

  const existingMetadata = existingUserData.user.user_metadata && typeof existingUserData.user.user_metadata === "object"
    ? existingUserData.user.user_metadata as Record<string, unknown>
    : {};

  const { error: metadataError } = await serviceClient.auth.admin.updateUserById(userId, {
    user_metadata: {
      ...existingMetadata,
      ...(metadataOverrides || {}),
      full_name: fullName || (typeof existingMetadata.full_name === "string" ? existingMetadata.full_name : ""),
      invited_by_super_admin: true,
      requires_password_setup: true,
    },
  });

  if (metadataError) {
    throw new Error("Não foi possível preparar o primeiro acesso do usuário.");
  }
}

async function rollbackProvisionedUser(
  serviceClient: ReturnType<typeof getServiceClient>,
  userId: string,
) {
  await serviceClient.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
  await serviceClient.from("profiles").delete().eq("user_id", userId);
  await serviceClient.auth.admin.deleteUser(userId);
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json(req, 401, {
        success: false,
        error: "unauthorized",
        message: "Sessão não encontrada. Faça login novamente.",
      });
    }

    const authenticated = await getAuthenticatedUser(authHeader);
    if (!authenticated.userId || !authenticated.user) {
      return json(req, authenticated.status, {
        success: false,
        error: authenticated.status === 403 ? "forbidden" : "unauthorized",
        message: authenticated.error || "Acesso negado.",
      });
    }

    if (req.method === "GET") {
      const auth = await verifySuperAdmin(authHeader);
      if (!auth.userId) {
        return json(req, auth.status, {
          success: false,
          error: auth.status === 403 ? "forbidden" : "unauthorized",
          message: auth.error || "Acesso negado.",
        });
      }

      const serviceClient = getServiceClient();
      const url = new URL(req.url);
      const page = parseInteger(url.searchParams.get("page"), 1);
      const perPage = Math.min(parseInteger(url.searchParams.get("per_page"), 50), 200);

      const { data: usersData, error: usersError } = await serviceClient.auth.admin.listUsers({
        page,
        perPage,
      });

      if (usersError) {
        return json(req, 500, {
          success: false,
          error: "list_users_failed",
          message: "Não foi possível carregar os usuários.",
        });
      }

      const users = usersData.users.map((u) => ({
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        full_name: u.user_metadata?.full_name || null,
        banned_until: u.banned_until || null,
        requires_password_setup: !!u.user_metadata?.requires_password_setup,
        invited_by_super_admin: !!u.user_metadata?.invited_by_super_admin,
      }));

      return json(req, 200, {
        success: true,
        users,
        total: usersData.total,
      });
    }

    const serviceClient = getServiceClient();

    if (req.method !== "POST") {
      return json(req, 405, {
        success: false,
        error: "method_not_allowed",
        message: "Método não permitido.",
      });
    }

    let body: Record<string, unknown> = {};

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        const parsed = await req.json();
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return json(req, 400, {
            success: false,
            error: "invalid_json",
            message: "Corpo da requisição inválido.",
          });
        }

        body = parsed as Record<string, unknown>;
      } catch {
        return json(req, 400, {
          success: false,
          error: "invalid_json",
          message: "Corpo da requisição inválido.",
        });
      }
    } else {
      const rawBody = await req.text();
      if (rawBody.trim()) {
        try {
          const parsed = JSON.parse(rawBody);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return json(req, 400, {
              success: false,
              error: "invalid_json",
              message: "Corpo da requisição inválido.",
            });
          }

          body = parsed as Record<string, unknown>;
        } catch {
          return json(req, 400, {
            success: false,
            error: "invalid_json",
            message: "Corpo da requisição inválido.",
          });
        }
      }
    }

    const action = typeof body.action === "string" ? body.action : null;
    if (!action) {
      return json(req, 400, {
        success: false,
        error: "invalid_action",
        message: "A ação informada é obrigatória.",
      });
    }

    const requiresSuperAdmin = action !== "sync_access";
    let callerId = authenticated.user.id;

    if (requiresSuperAdmin) {
      const auth = await verifySuperAdmin(authHeader);
      if (!auth.userId) {
        return json(req, auth.status, {
          success: false,
          error: auth.status === 403 ? "forbidden" : "unauthorized",
          message: auth.error || "Acesso negado.",
        });
      }

      callerId = auth.userId;
    }

    if (action === "create") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";

      if (!email || !password) {
        return json(req, 400, {
          success: false,
          error: "missing_required_fields",
          message: "Email e senha são obrigatórios.",
        });
      }

      if (!email.includes("@")) {
        return json(req, 400, {
          success: false,
          error: "invalid_email",
          message: "Informe um email válido.",
        });
      }

      if (password.length < 6) {
        return json(req, 400, {
          success: false,
          error: "invalid_password",
          message: "A senha precisa ter pelo menos 6 caracteres.",
        });
      }

      const { data: newUser, error: createError } = await serviceClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          invited_by_super_admin: true,
          requires_password_setup: true,
        },
        app_metadata: {
          // app_metadata só é gravável via service role — fonte da verdade para sync_access.
          invited_by_super_admin: true,
        },
      });

      if (createError) {
        const normalized = normalizeCreateError(createError.message || "");
        return json(req, 400, {
          success: false,
          error: normalized.error,
          message: normalized.message,
        });
      }

      try {
        await ensureProfileAndAdminRole(serviceClient, newUser.user.id, fullName);
      } catch (error) {
        await rollbackProvisionedUser(serviceClient, newUser.user.id);
        throw error;
      }

      await writeAudit(req, {
        actor_user_id: callerId,
        actor_role: "super_admin",
        action: "admin_user.create",
        target_type: "auth.user",
        target_id: newUser.user.id,
        metadata: { email, full_name: fullName },
      });

      return json(req, 200, {
        success: true,
        message: "Usuário criado com acesso admin. No primeiro login, ele deverá definir a senha definitiva e concluir a configuração inicial.",
        user: {
          id: newUser.user.id,
          email: newUser.user.email ?? null,
          requires_password_setup: true,
          invited_by_super_admin: true,
        },
      });
    }

    if (action === "sync_access") {
      // Verificação autoritativa: app_metadata só pode ser definido pela service role.
      // user_metadata é editável pelo próprio usuário e NÃO pode ser usado como guard.
      const { data: trustedUser, error: trustedUserError } =
        await serviceClient.auth.admin.getUserById(authenticated.user.id);

      if (trustedUserError || !trustedUser?.user) {
        return json(req, 403, {
          success: false,
          error: "forbidden",
          message: "Não foi possível validar a conta.",
        });
      }

      const invitedFlag =
        (trustedUser.user.app_metadata as Record<string, unknown> | null)?.invited_by_super_admin === true;

      if (!invitedFlag) {
        return json(req, 403, {
          success: false,
          error: "forbidden",
          message: "Essa conta não pode sincronizar acesso automaticamente.",
        });
      }

      const currentUserId = authenticated.user.id;
      const fullName = typeof trustedUser.user.user_metadata?.full_name === "string"
        ? (trustedUser.user.user_metadata.full_name as string)
        : "";

      try {
        await ensureProfileAndAdminRole(serviceClient, currentUserId, fullName);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Não foi possível corrigir o acesso da conta.";
        return json(req, 500, {
          success: false,
          error: "sync_access_failed",
          message,
        });
      }

      return json(req, 200, {
        success: true,
        message: "Acesso administrativo sincronizado com sucesso.",
        user: {
          id: currentUserId,
          email: authenticated.user.email ?? null,
          requires_password_setup: !!authenticated.user.user_metadata?.requires_password_setup,
          invited_by_super_admin: !!authenticated.user.user_metadata?.invited_by_super_admin,
        },
      });
    }

    const userId = typeof body.user_id === "string" ? body.user_id : "";

    if (action === "repair_admin_access") {
      if (!userId) {
        return json(req, 400, {
          success: false,
          error: "missing_user_id",
          message: "user_id é obrigatório.",
        });
      }

      const { data: targetUserData, error: targetUserError } = await serviceClient.auth.admin.getUserById(userId);

      if (targetUserError || !targetUserData.user) {
        return json(req, 404, {
          success: false,
          error: "user_not_found",
          message: "Não foi possível localizar a conta para reparar o acesso.",
        });
      }

      const fullName = typeof targetUserData.user.user_metadata?.full_name === "string"
        ? targetUserData.user.user_metadata.full_name
        : "";

      try {
        await ensureProfileAndAdminRole(serviceClient, userId, fullName, {
          invited_by_super_admin: true,
          requires_password_setup: true,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Não foi possível reparar o acesso administrativo.";
        return json(req, 500, {
          success: false,
          error: "repair_admin_access_failed",
          message,
        });
      }

      return json(req, 200, {
        success: true,
        message: "Acesso administrativo reparado com sucesso.",
        user: {
          id: userId,
          email: targetUserData.user.email ?? null,
          requires_password_setup: true,
          invited_by_super_admin: true,
        },
      });
    }

    if (!userId) {
      return json(req, 400, {
        success: false,
        error: "missing_user_id",
        message: "user_id é obrigatório.",
      });
    }

    if ((action === "ban" || action === "delete") && userId === callerId) {
      return json(req, 400, {
        success: false,
        error: "self_action_not_allowed",
        message: action === "ban"
          ? "Você não pode bloquear a si mesmo."
          : "Você não pode excluir a si mesmo.",
      });
    }

    if (action === "ban") {
      const { error } = await serviceClient.auth.admin.updateUserById(userId, {
        ban_duration: "876000h",
      });

      if (error) {
        return json(req, 400, {
          success: false,
          error: "ban_failed",
          message: "Não foi possível bloquear o usuário.",
        });
      }

      await writeAudit(req, {
        actor_user_id: callerId,
        actor_role: "super_admin",
        action: "admin_user.ban",
        target_type: "auth.user",
        target_id: userId,
      });

      return json(req, 200, {
        success: true,
        message: "Usuário bloqueado com sucesso.",
      });
    }

    if (action === "unban") {
      const { error } = await serviceClient.auth.admin.updateUserById(userId, {
        ban_duration: "none",
      });

      if (error) {
        return json(req, 400, {
          success: false,
          error: "unban_failed",
          message: "Não foi possível desbloquear o usuário.",
        });
      }

      await writeAudit(req, {
        actor_user_id: callerId,
        actor_role: "super_admin",
        action: "admin_user.unban",
        target_type: "auth.user",
        target_id: userId,
      });

      return json(req, 200, {
        success: true,
        message: "Usuário desbloqueado com sucesso.",
      });
    }

    if (action === "delete") {
      const { error } = await serviceClient.auth.admin.deleteUser(userId);

      if (error) {
        return json(req, 400, {
          success: false,
          error: "delete_failed",
          message: "Não foi possível excluir o usuário.",
        });
      }

      await writeAudit(req, {
        actor_user_id: callerId,
        actor_role: "super_admin",
        action: "admin_user.delete",
        target_type: "auth.user",
        target_id: userId,
      });

      return json(req, 200, {
        success: true,
        message: "Usuário excluído com sucesso.",
      });
    }

    return json(req, 400, {
      success: false,
      error: "invalid_action",
      message: "Ação inválida.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno inesperado.";
    return json(req, 500, {
      success: false,
      error: "internal_error",
      message,
    });
  }
});
