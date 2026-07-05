#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { BubbleClient, type BubbleConstraint, type BubbleListOptions } from "./bubble-client.js";

// ── Configuration from environment ───────────────────────────────────────────

const APP_NAME = process.env.BUBBLE_APP_NAME ?? "";
const API_TOKEN = process.env.BUBBLE_API_TOKEN ?? "";
const ENVIRONMENT = (process.env.BUBBLE_ENVIRONMENT ?? "live") as
  | "live"
  | "test";
const CUSTOM_DOMAIN = process.env.BUBBLE_CUSTOM_DOMAIN;

function getClient(): BubbleClient {
  if (!APP_NAME || !API_TOKEN) {
    throw new Error(
      "BUBBLE_APP_NAME and BUBBLE_API_TOKEN environment variables are required"
    );
  }
  return new BubbleClient({
    appName: APP_NAME,
    apiToken: API_TOKEN,
    environment: ENVIRONMENT,
    customDomain: CUSTOM_DOMAIN,
  });
}

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS = [
  // ── Data API ──
  {
    name: "bubble_list_objects",
    description:
      "List objects of a given Bubble.io data type. Supports filtering with constraints, sorting, and pagination. Returns the results array, total count, cursor, and remaining count.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description:
            "The Bubble.io data type name (e.g. 'User', 'Product', 'Order'). Case-sensitive.",
        },
        limit: {
          type: "number",
          description:
            "Maximum number of records to return (1–100). Defaults to 100.",
        },
        cursor: {
          type: "number",
          description:
            "Pagination cursor — the index of the first record to return. Use the cursor value from a previous response to page through results.",
        },
        sort_field: {
          type: "string",
          description: "Field name to sort results by.",
        },
        descending: {
          type: "boolean",
          description:
            "Sort direction. true = descending (newest/largest first), false = ascending. Defaults to false.",
        },
        additional_sort_fields: {
          type: "array",
          description:
            "Secondary sort fields applied after the primary sort_field.",
          items: {
            type: "object",
            properties: {
              sort_field: { type: "string" },
              descending: { type: "boolean" },
            },
            required: ["sort_field"],
          },
        },
        constraints: {
          type: "array",
          description:
            "Filter constraints to narrow results. Each constraint targets one field.",
          items: {
            type: "object",
            properties: {
              key: {
                type: "string",
                description: "The field name to filter on.",
              },
              constraint_type: {
                type: "string",
                enum: [
                  "equals",
                  "not equal",
                  "is_empty",
                  "is_not_empty",
                  "text contains",
                  "not text contains",
                  "greater than",
                  "less than",
                  "greater than or equal to",
                  "less than or equal to",
                  "in",
                  "not in",
                  "contains",
                  "not contains",
                  "empty",
                  "not empty",
                  "geographic_search",
                ],
                description: "The comparison operation.",
              },
              value: {
                description:
                  "The value to compare against. Omit for is_empty / is_not_empty / empty / not empty. For 'in' / 'not in' pass an array of values.",
              },
            },
            required: ["key", "constraint_type"],
          },
        },
      },
      required: ["type"],
    },
  },
  {
    name: "bubble_get_object",
    description:
      "Retrieve a single Bubble.io object by its unique ID (_id field).",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name (e.g. 'User', 'Order').",
        },
        id: {
          type: "string",
          description: "The unique ID (_id) of the object to retrieve.",
        },
      },
      required: ["type", "id"],
    },
  },
  {
    name: "bubble_create_object",
    description:
      "Create a new object of a given Bubble.io data type. Returns the new object's unique ID.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        fields: {
          type: "object",
          description:
            "Key-value pairs of field names and their values. Field names are case-sensitive and must match your Bubble.io app's data type definition.",
          additionalProperties: true,
        },
      },
      required: ["type", "fields"],
    },
  },
  {
    name: "bubble_update_object",
    description:
      "Partially update an existing Bubble.io object using PATCH semantics — only specified fields are modified, all others remain unchanged.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        id: {
          type: "string",
          description: "The unique ID (_id) of the object to update.",
        },
        fields: {
          type: "object",
          description: "Fields to update. Only provided fields are changed.",
          additionalProperties: true,
        },
      },
      required: ["type", "id", "fields"],
    },
  },
  {
    name: "bubble_replace_object",
    description:
      "Fully replace a Bubble.io object using PUT semantics — all unspecified fields are cleared/reset to default. Use bubble_update_object for partial updates.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        id: {
          type: "string",
          description: "The unique ID (_id) of the object to replace.",
        },
        fields: {
          type: "object",
          description:
            "Complete set of field values for the replacement object.",
          additionalProperties: true,
        },
      },
      required: ["type", "id", "fields"],
    },
  },
  {
    name: "bubble_delete_object",
    description:
      "Permanently delete a Bubble.io object by type and ID. This action is irreversible.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        id: {
          type: "string",
          description: "The unique ID (_id) of the object to delete.",
        },
      },
      required: ["type", "id"],
    },
  },
  {
    name: "bubble_bulk_create_objects",
    description:
      "Create multiple Bubble.io objects of the same type in a single API call. More efficient than calling bubble_create_object repeatedly.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        objects: {
          type: "array",
          description: "Array of objects to create. Each item is a field map.",
          items: {
            type: "object",
            additionalProperties: true,
          },
        },
      },
      required: ["type", "objects"],
    },
  },
  {
    name: "bubble_search_objects",
    description:
      "Advanced search across a Bubble.io data type using multiple constraints with AND logic. Returns matching objects with full pagination support. Use this for complex queries combining several filters.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type to search.",
        },
        constraints: {
          type: "array",
          description:
            "One or more filter constraints combined with AND logic.",
          items: {
            type: "object",
            properties: {
              key: { type: "string", description: "Field name to filter on." },
              constraint_type: {
                type: "string",
                enum: [
                  "equals",
                  "not equal",
                  "is_empty",
                  "is_not_empty",
                  "text contains",
                  "not text contains",
                  "greater than",
                  "less than",
                  "greater than or equal to",
                  "less than or equal to",
                  "in",
                  "not in",
                  "contains",
                  "not contains",
                  "empty",
                  "not empty",
                  "geographic_search",
                ],
              },
              value: {
                description:
                  "Comparison value. Omit for emptiness checks. For 'in'/'not in' pass an array.",
              },
            },
            required: ["key", "constraint_type"],
          },
        },
        limit: { type: "number", description: "Max records to return (1–100)." },
        cursor: { type: "number", description: "Pagination cursor." },
        sort_field: { type: "string" },
        descending: { type: "boolean" },
      },
      required: ["type", "constraints"],
    },
  },
  // ── Workflow API ──
  {
    name: "bubble_trigger_workflow",
    description:
      "Trigger a Bubble.io backend workflow (API workflow) by name. You can pass any parameters the workflow expects. Returns the workflow's response data if any is configured.",
    inputSchema: {
      type: "object",
      properties: {
        workflow_name: {
          type: "string",
          description:
            "The exact name of the Bubble.io API workflow to trigger (as configured in the Bubble editor under Backend Workflows).",
        },
        params: {
          type: "object",
          description:
            "Parameters to pass to the workflow. Keys and values depend on what the workflow expects.",
          additionalProperties: true,
        },
      },
      required: ["workflow_name"],
    },
  },
  // ── File API ──
  {
    name: "bubble_upload_file_from_url",
    description:
      "Upload a file to Bubble.io's file storage by providing a publicly accessible URL. Returns the Bubble.io file URL that can be stored in a File field.",
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description:
            "A publicly accessible URL of the file to upload (e.g. an S3 URL, CDN URL, or direct download link).",
        },
        filename: {
          type: "string",
          description:
            "Optional. The desired filename to use in Bubble.io storage.",
        },
      },
      required: ["url"],
    },
  },
  {
    name: "bubble_upload_file_base64",
    description:
      "Upload a file to Bubble.io's file storage using base64-encoded content. Returns the Bubble.io file URL.",
    inputSchema: {
      type: "object",
      properties: {
        content: {
          type: "string",
          description: "Base64-encoded file content.",
        },
        filename: {
          type: "string",
          description: "The filename including extension (e.g. 'report.pdf').",
        },
        content_type: {
          type: "string",
          description:
            "MIME type of the file (e.g. 'image/png', 'application/pdf', 'text/csv').",
        },
      },
      required: ["content", "filename", "content_type"],
    },
  },
  // ── Meta / Introspection ──
  {
    name: "bubble_get_app_meta",
    description:
      "Retrieve metadata about the connected Bubble.io app, including its name and API configuration.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "bubble_list_types",
    description:
      "List all data types available in the Bubble.io app's database via the Meta API. Returns type names and their field schemas.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "bubble_get_type_schema",
    description:
      "Get the full field schema for a specific Bubble.io data type — field names, types, and options. Use this to discover what fields are available before creating or updating objects.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The data type name to introspect.",
        },
      },
      required: ["type"],
    },
  },
  // ── Convenience / Utility ──
  {
    name: "bubble_paginate_all",
    description:
      "Retrieve ALL records of a Bubble.io data type by automatically paginating through all pages. Use with caution for large datasets. Returns the complete combined results array.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        constraints: {
          type: "array",
          description: "Optional filter constraints.",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
        sort_field: { type: "string" },
        descending: { type: "boolean" },
        max_records: {
          type: "number",
          description:
            "Safety limit — stop fetching once this many records have been collected. Defaults to 10000.",
        },
      },
      required: ["type"],
    },
  },
  {
    name: "bubble_count_objects",
    description:
      "Count the number of objects of a given type that match optional constraints. More efficient than fetching all records just to count them.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        constraints: {
          type: "array",
          description: "Optional filter constraints.",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
      },
      required: ["type"],
    },
  },
  {
    name: "bubble_find_one",
    description:
      "Find the first object matching given constraints. Returns null if no match found. Equivalent to listing with limit=1.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        constraints: {
          type: "array",
          description: "Filter constraints to identify the record.",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
        sort_field: { type: "string" },
        descending: { type: "boolean" },
      },
      required: ["type", "constraints"],
    },
  },
  {
    name: "bubble_upsert_object",
    description:
      "Find an object matching the lookup constraints and update it, or create a new one if no match is found. Returns whether the object was created or updated, plus the object ID.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        lookup_constraints: {
          type: "array",
          description:
            "Constraints used to find the existing record (e.g. match by email or external ID).",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
        fields: {
          type: "object",
          description: "Fields to set on create or update.",
          additionalProperties: true,
        },
      },
      required: ["type", "lookup_constraints", "fields"],
    },
  },
  {
    name: "bubble_batch_delete",
    description:
      "Delete multiple Bubble.io objects that match given constraints. Returns the count of deleted records. Use with care — deletions are irreversible.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        constraints: {
          type: "array",
          description:
            "Constraints to identify which records to delete. All matched records will be deleted.",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
        dry_run: {
          type: "boolean",
          description:
            "If true, find and return matching objects without actually deleting them. Use to preview what will be deleted.",
        },
      },
      required: ["type", "constraints"],
    },
  },
  {
    name: "bubble_batch_update",
    description:
      "Update multiple Bubble.io objects that match given constraints with the same field values. Returns the count of updated records.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "The Bubble.io data type name.",
        },
        constraints: {
          type: "array",
          description: "Constraints to identify which records to update.",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
        fields: {
          type: "object",
          description: "Fields to update on all matched records.",
          additionalProperties: true,
        },
        dry_run: {
          type: "boolean",
          description:
            "If true, return matching objects without updating. Use to preview what will be changed.",
        },
      },
      required: ["type", "constraints", "fields"],
    },
  },
  {
    name: "bubble_get_user",
    description:
      "Retrieve a Bubble.io User record by ID or by email address (using a constraint). Shorthand for common user lookups.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "The user's unique ID (_id). Provide either id or email.",
        },
        email: {
          type: "string",
          description:
            "The user's email address. Provide either id or email.",
        },
      },
    },
  },
  {
    name: "bubble_list_users",
    description:
      "List Bubble.io User records with optional filtering and pagination. Shorthand for bubble_list_objects with type='User'.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max records (1-100)." },
        cursor: { type: "number", description: "Pagination cursor." },
        sort_field: { type: "string" },
        descending: { type: "boolean" },
        constraints: {
          type: "array",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              constraint_type: { type: "string" },
              value: {},
            },
            required: ["key", "constraint_type"],
          },
        },
      },
    },
  },
  {
    name: "bubble_raw_api_call",
    description:
      "Make a raw HTTP request to the Bubble.io API for any endpoint not covered by other tools. Use this for advanced or undocumented endpoints.",
    inputSchema: {
      type: "object",
      properties: {
        method: {
          type: "string",
          enum: ["GET", "POST", "PATCH", "PUT", "DELETE"],
          description: "HTTP method.",
        },
        path: {
          type: "string",
          description:
            "API path relative to the base URL (e.g. '/obj/User', '/wf/my-workflow', '/file'). Must start with '/'.",
        },
        body: {
          type: "object",
          description: "Request body for POST/PATCH/PUT requests.",
          additionalProperties: true,
        },
        query_params: {
          type: "object",
          description: "Query string parameters as key-value pairs.",
          additionalProperties: { type: "string" },
        },
      },
      required: ["method", "path"],
    },
  },
];

// ── Handler implementation ────────────────────────────────────────────────────

async function handleTool(
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const client = getClient();

  switch (name) {
    case "bubble_list_objects": {
      const options: BubbleListOptions = {
        limit: args.limit as number | undefined,
        cursor: args.cursor as number | undefined,
        sort_field: args.sort_field as string | undefined,
        descending: args.descending as boolean | undefined,
        constraints: args.constraints as BubbleConstraint[] | undefined,
        additional_sort_fields: args.additional_sort_fields as
          | Array<{ sort_field: string; descending?: boolean }>
          | undefined,
      };
      return client.listObjects(args.type as string, options);
    }

    case "bubble_get_object":
      return client.getObject(args.type as string, args.id as string);

    case "bubble_create_object":
      return client.createObject(
        args.type as string,
        args.fields as Record<string, unknown>
      );

    case "bubble_update_object":
      return client.updateObject(
        args.type as string,
        args.id as string,
        args.fields as Record<string, unknown>
      );

    case "bubble_replace_object":
      return client.replaceObject(
        args.type as string,
        args.id as string,
        args.fields as Record<string, unknown>
      );

    case "bubble_delete_object":
      return client.deleteObject(args.type as string, args.id as string);

    case "bubble_bulk_create_objects":
      return client.bulkCreateObjects(
        args.type as string,
        args.objects as Record<string, unknown>[]
      );

    case "bubble_search_objects": {
      const options: BubbleListOptions = {
        limit: args.limit as number | undefined,
        cursor: args.cursor as number | undefined,
        sort_field: args.sort_field as string | undefined,
        descending: args.descending as boolean | undefined,
        constraints: args.constraints as BubbleConstraint[],
      };
      return client.listObjects(args.type as string, options);
    }

    case "bubble_trigger_workflow":
      return client.triggerWorkflow(
        args.workflow_name as string,
        args.params as Record<string, unknown> | undefined
      );

    case "bubble_upload_file_from_url":
      return client.uploadFileFromUrl(
        args.url as string,
        args.filename as string | undefined
      );

    case "bubble_upload_file_base64":
      return client.uploadFileBase64(
        args.content as string,
        args.filename as string,
        args.content_type as string
      );

    case "bubble_get_app_meta":
      return client.getAppMeta();

    case "bubble_list_types":
      return client.listTypes();

    case "bubble_get_type_schema":
      return client.getTypeSchema(args.type as string);

    case "bubble_paginate_all": {
      const type = args.type as string;
      const maxRecords = (args.max_records as number | undefined) ?? 10000;
      const pageSize = 100;
      let cursor = 0;
      const allResults: unknown[] = [];

      while (allResults.length < maxRecords) {
        const options: BubbleListOptions = {
          cursor,
          limit: pageSize,
          sort_field: args.sort_field as string | undefined,
          descending: args.descending as boolean | undefined,
          constraints: args.constraints as BubbleConstraint[] | undefined,
        };
        const page = await client.listObjects(type, options);
        const results = page.response.results;
        allResults.push(...results);

        if (page.response.remaining === 0 || results.length < pageSize) break;
        cursor = page.response.cursor + results.length;
      }

      return {
        type,
        total_fetched: allResults.length,
        results: allResults.slice(0, maxRecords),
      };
    }

    case "bubble_count_objects": {
      const result = await client.listObjects(args.type as string, {
        limit: 1,
        constraints: args.constraints as BubbleConstraint[] | undefined,
      });
      return {
        type: args.type,
        count: result.response.count,
        remaining: result.response.remaining,
        total: result.response.count + result.response.remaining,
      };
    }

    case "bubble_find_one": {
      const result = await client.listObjects(args.type as string, {
        limit: 1,
        constraints: args.constraints as BubbleConstraint[],
        sort_field: args.sort_field as string | undefined,
        descending: args.descending as boolean | undefined,
      });
      const item = result.response.results[0] ?? null;
      return { found: item !== null, object: item };
    }

    case "bubble_upsert_object": {
      const type = args.type as string;
      const lookupConstraints = args.lookup_constraints as BubbleConstraint[];
      const fields = args.fields as Record<string, unknown>;

      const existing = await client.listObjects(type, {
        limit: 1,
        constraints: lookupConstraints,
      });

      if (existing.response.results.length > 0) {
        const existingObj = existing.response.results[0] as Record<
          string,
          unknown
        >;
        const id = existingObj._id as string;
        await client.updateObject(type, id, fields);
        return { action: "updated", id, object: existingObj };
      } else {
        const created = await client.createObject(type, fields);
        return { action: "created", id: created.id };
      }
    }

    case "bubble_batch_delete": {
      const type = args.type as string;
      const constraints = args.constraints as BubbleConstraint[];
      const dryRun = args.dry_run as boolean | undefined;

      // Fetch all matching records
      let cursor = 0;
      const matched: Record<string, unknown>[] = [];
      while (true) {
        const page = await client.listObjects<Record<string, unknown>>(type, {
          cursor,
          limit: 100,
          constraints,
        });
        matched.push(...page.response.results);
        if (
          page.response.remaining === 0 ||
          page.response.results.length < 100
        )
          break;
        cursor += 100;
      }

      if (dryRun) {
        return { dry_run: true, would_delete: matched.length, objects: matched };
      }

      let deleted = 0;
      for (const obj of matched) {
        await client.deleteObject(type, obj._id as string);
        deleted++;
      }
      return { deleted, ids: matched.map((o) => o._id) };
    }

    case "bubble_batch_update": {
      const type = args.type as string;
      const constraints = args.constraints as BubbleConstraint[];
      const fields = args.fields as Record<string, unknown>;
      const dryRun = args.dry_run as boolean | undefined;

      let cursor = 0;
      const matched: Record<string, unknown>[] = [];
      while (true) {
        const page = await client.listObjects<Record<string, unknown>>(type, {
          cursor,
          limit: 100,
          constraints,
        });
        matched.push(...page.response.results);
        if (
          page.response.remaining === 0 ||
          page.response.results.length < 100
        )
          break;
        cursor += 100;
      }

      if (dryRun) {
        return { dry_run: true, would_update: matched.length, objects: matched };
      }

      let updated = 0;
      for (const obj of matched) {
        await client.updateObject(type, obj._id as string, fields);
        updated++;
      }
      return { updated, ids: matched.map((o) => o._id) };
    }

    case "bubble_get_user": {
      if (args.id) {
        return client.getObject("User", args.id as string);
      } else if (args.email) {
        const result = await client.listObjects("User", {
          limit: 1,
          constraints: [
            {
              key: "email",
              constraint_type: "equals",
              value: args.email,
            },
          ],
        });
        const user = result.response.results[0] ?? null;
        return { found: user !== null, user };
      }
      throw new Error("Provide either id or email");
    }

    case "bubble_list_users": {
      return client.listObjects("User", {
        limit: args.limit as number | undefined,
        cursor: args.cursor as number | undefined,
        sort_field: args.sort_field as string | undefined,
        descending: args.descending as boolean | undefined,
        constraints: args.constraints as BubbleConstraint[] | undefined,
      });
    }

    case "bubble_raw_api_call": {
      // Access private method via type cast
      const c = client as unknown as {
        request: <T>(
          method: string,
          path: string,
          body?: unknown,
          queryParams?: Record<string, string>
        ) => Promise<T>;
      };
      return c.request(
        args.method as string,
        args.path as string,
        args.body,
        args.query_params as Record<string, string> | undefined
      );
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ── Server setup ──────────────────────────────────────────────────────────────

const server = new Server(
  {
    name: "bubble-io-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    const result = await handleTool(name, (args ?? {}) as Record<string, unknown>);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Bubble.io MCP server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
