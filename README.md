# Bubble.io MCP Server

A comprehensive Model Context Protocol (MCP) server for [Bubble.io](https://bubble.io) — giving AI assistants full access to your Bubble.io app's Data API, Workflow API, and File API.

## Features

### Data API
| Tool | Description |
|------|-------------|
| `bubble_list_objects` | List any data type with filtering, sorting, pagination |
| `bubble_get_object` | Get a single object by ID |
| `bubble_create_object` | Create a new object |
| `bubble_update_object` | Partially update an object (PATCH) |
| `bubble_replace_object` | Fully replace an object (PUT) |
| `bubble_delete_object` | Delete an object |
| `bubble_bulk_create_objects` | Create many objects in one call |
| `bubble_search_objects` | Advanced multi-constraint search |

### Workflow API
| Tool | Description |
|------|-------------|
| `bubble_trigger_workflow` | Trigger any backend API workflow by name |

### File API
| Tool | Description |
|------|-------------|
| `bubble_upload_file_from_url` | Upload a file to Bubble.io by URL |
| `bubble_upload_file_base64` | Upload a file to Bubble.io as base64 |

### Meta / Introspection
| Tool | Description |
|------|-------------|
| `bubble_get_app_meta` | App metadata |
| `bubble_list_types` | All data types and schemas |
| `bubble_get_type_schema` | Schema for a specific data type |

### Convenience / Batch Tools
| Tool | Description |
|------|-------------|
| `bubble_paginate_all` | Fetch all records across all pages |
| `bubble_count_objects` | Count matching records efficiently |
| `bubble_find_one` | Find the first matching record |
| `bubble_upsert_object` | Create or update (upsert) |
| `bubble_batch_delete` | Delete all records matching constraints |
| `bubble_batch_update` | Update all records matching constraints |
| `bubble_get_user` | Get a user by ID or email |
| `bubble_list_users` | List users with filters |
| `bubble_raw_api_call` | Raw API call for any endpoint |

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Get your API token from your Bubble.io editor: **Settings → API → API token**

### 3. Build

```bash
npm run build
```

### 4. Configure Claude Desktop (or other MCP client)

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "bubble-io": {
      "command": "node",
      "args": ["/path/to/bubble-io-mcp/dist/index.js"],
      "env": {
        "BUBBLE_APP_NAME": "your-app-name",
        "BUBBLE_API_TOKEN": "your-api-token",
        "BUBBLE_ENVIRONMENT": "live"
      }
    }
  }
}
```

Or with `npx` after publishing:

```json
{
  "mcpServers": {
    "bubble-io": {
      "command": "npx",
      "args": ["-y", "bubble-io-mcp"],
      "env": {
        "BUBBLE_APP_NAME": "your-app-name",
        "BUBBLE_API_TOKEN": "your-api-token"
      }
    }
  }
}
```

## Constraint types

When filtering with constraints, use these `constraint_type` values:

| Type | Meaning |
|------|---------|
| `equals` | Exact match |
| `not equal` | Not equal |
| `is_empty` | Field is empty/null |
| `is_not_empty` | Field has a value |
| `text contains` | Text substring match |
| `not text contains` | Text does not contain |
| `greater than` | Numeric/date greater than |
| `less than` | Numeric/date less than |
| `greater than or equal to` | >= |
| `less than or equal to` | <= |
| `in` | Value is in list (pass array as value) |
| `not in` | Value not in list |
| `contains` | List field contains value |
| `not contains` | List field does not contain value |
| `empty` | (same as is_empty) |
| `not empty` | (same as is_not_empty) |
| `geographic_search` | Geographic proximity search |

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `BUBBLE_APP_NAME` | Yes | Your app's subdomain |
| `BUBBLE_API_TOKEN` | Yes | API Bearer token |
| `BUBBLE_ENVIRONMENT` | No | `live` (default) or `test` |
| `BUBBLE_CUSTOM_DOMAIN` | No | Custom domain if not using `.bubbleapps.io` |

## Bubble.io API requirements

- Enable the **Data API** in Bubble: **Settings → API → Enable Data API**
- Enable the **Workflow API** for backend workflows
- Set appropriate **privacy rules** to allow API access to the data types you need
- For file uploads, ensure the **File Manager** API is enabled
