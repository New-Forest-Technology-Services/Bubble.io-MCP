export interface BubbleConfig {
  appName: string;
  apiToken: string;
  environment?: "live" | "test";
  customDomain?: string;
}

export interface BubbleConstraint {
  key: string;
  constraint_type:
    | "equals"
    | "not equal"
    | "is_empty"
    | "is_not_empty"
    | "text contains"
    | "not text contains"
    | "greater than"
    | "less than"
    | "greater than or equal to"
    | "less than or equal to"
    | "in"
    | "not in"
    | "contains"
    | "not contains"
    | "empty"
    | "not empty"
    | "geographic_search";
  value?: unknown;
}

export interface BubbleListOptions {
  cursor?: number;
  limit?: number;
  sort_field?: string;
  descending?: boolean;
  constraints?: BubbleConstraint[];
  additional_sort_fields?: Array<{ sort_field: string; descending?: boolean }>;
}

export interface BubbleListResponse<T = Record<string, unknown>> {
  response: {
    cursor: number;
    results: T[];
    count: number;
    remaining: number;
  };
}

export interface BubbleObjectResponse<T = Record<string, unknown>> {
  response: T;
}

export interface BubbleCreateResponse {
  id: string;
  status: string;
}

export interface BubbleWorkflowResponse {
  status: string;
  response?: Record<string, unknown>;
}

export interface BubbleFileUploadResponse {
  body: string;
}

export class BubbleClient {
  private baseUrl: string;
  private apiToken: string;

  constructor(config: BubbleConfig) {
    const env = config.environment ?? "live";
    if (config.customDomain) {
      this.baseUrl = `https://${config.customDomain}/api/1.1`;
    } else {
      const subdomain =
        env === "test"
          ? `${config.appName}.bubbleapps.io/version-test`
          : `${config.appName}.bubbleapps.io`;
      this.baseUrl = `https://${subdomain}/api/1.1`;
    }
    this.apiToken = config.apiToken;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiToken}`,
      "Content-Type": "application/json",
    };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    queryParams?: Record<string, string>
  ): Promise<T> {
    let url = `${this.baseUrl}${path}`;
    if (queryParams && Object.keys(queryParams).length > 0) {
      const qs = new URLSearchParams(queryParams).toString();
      url = `${url}?${qs}`;
    }

    const response = await fetch(url, {
      method,
      headers: this.headers(),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    if (!response.ok) {
      const errorMsg =
        typeof data === "object" && data !== null && "message" in data
          ? (data as Record<string, string>).message
          : text;
      throw new Error(
        `Bubble API error ${response.status}: ${errorMsg}`
      );
    }

    return data as T;
  }

  // ── Data API ──────────────────────────────────────────────────────────────

  async listObjects<T = Record<string, unknown>>(
    type: string,
    options: BubbleListOptions = {}
  ): Promise<BubbleListResponse<T>> {
    const params: Record<string, string> = {};
    if (options.cursor !== undefined)
      params.cursor = String(options.cursor);
    if (options.limit !== undefined)
      params.limit = String(options.limit);
    if (options.sort_field) params.sort_field = options.sort_field;
    if (options.descending !== undefined)
      params.descending = String(options.descending);
    if (options.constraints && options.constraints.length > 0)
      params.constraints = JSON.stringify(options.constraints);
    if (
      options.additional_sort_fields &&
      options.additional_sort_fields.length > 0
    )
      params.additional_sort_fields = JSON.stringify(
        options.additional_sort_fields
      );

    return this.request<BubbleListResponse<T>>(
      "GET",
      `/obj/${encodeURIComponent(type)}`,
      undefined,
      params
    );
  }

  async getObject<T = Record<string, unknown>>(
    type: string,
    id: string
  ): Promise<BubbleObjectResponse<T>> {
    return this.request<BubbleObjectResponse<T>>(
      "GET",
      `/obj/${encodeURIComponent(type)}/${encodeURIComponent(id)}`
    );
  }

  async createObject(
    type: string,
    fields: Record<string, unknown>
  ): Promise<BubbleCreateResponse> {
    return this.request<BubbleCreateResponse>(
      "POST",
      `/obj/${encodeURIComponent(type)}`,
      fields
    );
  }

  async updateObject(
    type: string,
    id: string,
    fields: Record<string, unknown>
  ): Promise<{ status: string }> {
    return this.request<{ status: string }>(
      "PATCH",
      `/obj/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      fields
    );
  }

  async replaceObject(
    type: string,
    id: string,
    fields: Record<string, unknown>
  ): Promise<{ status: string }> {
    return this.request<{ status: string }>(
      "PUT",
      `/obj/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      fields
    );
  }

  async deleteObject(
    type: string,
    id: string
  ): Promise<{ status: string }> {
    return this.request<{ status: string }>(
      "DELETE",
      `/obj/${encodeURIComponent(type)}/${encodeURIComponent(id)}`
    );
  }

  async bulkCreateObjects(
    type: string,
    objects: Record<string, unknown>[]
  ): Promise<{ status: string; ids?: string[] }> {
    return this.request<{ status: string; ids?: string[] }>(
      "POST",
      `/obj/${encodeURIComponent(type)}/bulk`,
      objects
    );
  }

  // ── Workflow API ──────────────────────────────────────────────────────────

  async triggerWorkflow(
    workflowName: string,
    params?: Record<string, unknown>
  ): Promise<BubbleWorkflowResponse> {
    return this.request<BubbleWorkflowResponse>(
      "POST",
      `/wf/${encodeURIComponent(workflowName)}`,
      params ?? {}
    );
  }

  // ── File Upload API ───────────────────────────────────────────────────────

  async uploadFileFromUrl(
    fileUrl: string,
    filename?: string
  ): Promise<BubbleFileUploadResponse> {
    const body: Record<string, string> = { url: fileUrl };
    if (filename) body.filename = filename;
    return this.request<BubbleFileUploadResponse>(
      "POST",
      "/file",
      body
    );
  }

  async uploadFileBase64(
    base64Content: string,
    filename: string,
    contentType: string
  ): Promise<BubbleFileUploadResponse> {
    return this.request<BubbleFileUploadResponse>("POST", "/file", {
      content: base64Content,
      filename,
      "content-type": contentType,
    });
  }

  // ── Meta / Introspection ──────────────────────────────────────────────────

  async getTypeSchema(type: string): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>(
      "GET",
      `/meta/types/${encodeURIComponent(type)}`
    );
  }

  async listTypes(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("GET", "/meta/types");
  }

  async getAppMeta(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("GET", "/meta");
  }
}
