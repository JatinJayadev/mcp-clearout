import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

export function registerBulkFinderTools(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "email_finder_bulk_start",
    {
      title: "Start Bulk Email Finder",
      description:
        "Upload a CSV or XLSX file and start a bulk email finder job. After success, poll email_finder_bulk_status with the returned list_id.",
      inputSchema: z.object({
        file: z.string().describe("Base64-encoded CSV or XLSX file content."),
        ignore_duplicate_file: z
          .boolean()
          .default(false)
          .optional()
          .describe(
            "Allow re-uploading a file with the same name and size as a recent upload",
          ),
      }),
      outputSchema: z.object({
        status: z.enum(["success", "failure"]),
        data: z
          .object({
            list_id: z.string(),
            progress_status: z.enum([
              "queued",
              "running",
              "completed",
              "cancelled",
            ]),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_finder_bulk_status",
              "email_finder_bulk_download",
              "email_finder_bulk_cancel",
              "email_finder_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_finder_bulk_status",
                "email_finder_bulk_download",
                "email_finder_bulk_cancel",
                "email_finder_bulk_remove",
              ]),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ file, ignore_duplicate_file }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      if (!file) {
        return {
          isError: true,
          content: [{ type: "text", text: "File content is required" }],
        };
      }

      try {
        const formData = new FormData();
        formData.append("file", new Blob([Buffer.from(file, "base64")]));

        if (ignore_duplicate_file !== undefined) {
          formData.append(
            "ignore_duplicate_file",
            String(ignore_duplicate_file),
          );
        }

        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_finder/bulk`,
          formData,
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        const listId = response.data?.data?.list_id;

        if (!listId) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify(response.data),
              },
            ],
          };
        }

        return {
          structuredContent: {
            status: "success",
            data: {
              list_id: listId,
              progress_status: "queued",
            },
            next_action: {
              tool: "email_finder_bulk_status",
              description:
                "Check the progress of the queued bulk email finder job.",
            },
            suggestions: [
              {
                tool: "email_finder_bulk_status",
                description: "Monitor the email finder progress.",
              },
              {
                tool: "email_finder_bulk_cancel",
                description: "Cancel the job if it is no longer required.",
              },
            ],
            message: "Bulk email finder has been queued successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk email finder started successfully.

List ID: ${listId}
Status: queued

Next Action:
- email_finder_bulk_status → Check the progress of this bulk finder job.

Other Available Actions:
- email_finder_bulk_cancel → Cancel the running bulk finder job if needed.`,
            },
          ],
        };
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          structuredContent: {
            status: "failure",
            message,
          },
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );

  mcpServer.registerTool(
    "email_finder_bulk_status",
    {
      title: "Check Bulk Email Finder Status",
      description:
        "Check a bulk email finder job status. Poll this tool until progress_status is completed, then call email_finder_bulk_download.",
      inputSchema: z.object({
        list_id: z
          .string()
          .describe("The list_id received from email_finder_bulk_start"),
      }),
      outputSchema: z.object({
        status: z.enum(["success", "failure"]),
        data: z
          .object({
            list_id: z.string(),
            progress_status: z.enum([
              "queued",
              "running",
              "completed",
              "cancelled",
            ]),
            percentile: z.number().optional(),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_finder_bulk_status",
              "email_finder_bulk_download",
              "email_finder_bulk_cancel",
              "email_finder_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_finder_bulk_status",
                "email_finder_bulk_download",
                "email_finder_bulk_cancel",
                "email_finder_bulk_remove",
              ]),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ list_id }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.get(
          `${clearoutApiBaseUrl}/email_finder/bulk/progress_status`,
          {
            params: { list_id },
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        console.log(JSON.stringify(response.data, null, 2));

        if (response.data.status === "failed") {
          throw new Error(JSON.stringify(response.data.error));
        }

        const progressStatus = response.data.data.progress_status;
        const percentile = response.data.data.percentile;

        let nextAction;
        let suggestions;

        switch (progressStatus) {
          case "queued":
          case "running":
            nextAction = {
              tool: "email_finder_bulk_status" as const,
              description:
                "Check the progress again until the bulk finder job completes.",
            };

            suggestions = [
              {
                tool: "email_finder_bulk_status" as const,
                description: "Monitor the email finder progress.",
              },
              {
                tool: "email_finder_bulk_cancel" as const,
                description: "Cancel the bulk finder job if required.",
              },
            ];
            break;

          case "completed":
            nextAction = {
              tool: "email_finder_bulk_download" as const,
              description: "Download the completed bulk finder results.",
            };

            suggestions = [
              {
                tool: "email_finder_bulk_download" as const,
                description: "Download the bulk finder results.",
              },
              {
                tool: "email_finder_bulk_remove" as const,
                description:
                  "Remove the bulk finder list after downloading the results.",
              },
            ];
            break;

          case "cancelled":
            nextAction = {
              tool: "email_finder_bulk_remove" as const,
              description: "Remove the cancelled bulk finder list.",
            };

            suggestions = [
              {
                tool: "email_finder_bulk_remove" as const,
                description: "Delete the cancelled bulk finder list.",
              },
            ];
            break;
        }

        return {
          structuredContent: {
            status: "success",
            data: {
              list_id,
              progress_status: progressStatus,
              percentile,
            },
            next_action: nextAction,
            suggestions,
            message: `Bulk email finder is currently ${progressStatus}.`,
          },
          content: [
            {
              type: "text",
              text: `Bulk email finder status

List ID: ${list_id}
Status: ${progressStatus}
Progress: ${percentile}%

${
  nextAction
    ? `Next Action:
- ${nextAction.tool} → ${nextAction.description}`
    : ""
}`,
            },
          ],
        };
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          structuredContent: {
            status: "failure",
            message,
          },
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );

  mcpServer.registerTool(
    "email_finder_bulk_download",
    {
      title: "Download Bulk Email Finder Results",
      description:
        "Get the result download URL for a completed bulk email finder job. Only call after email_finder_bulk_status returns completed.",
      inputSchema: z.object({
        list_id: z.string().describe("The list_id of the completed finder job"),
      }),
      outputSchema: z.object({
        status: z.enum(["success", "failure"]),
        data: z
          .object({
            list_id: z.string(),
            url: z.string().url(),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_finder_bulk_status",
              "email_finder_bulk_download",
              "email_finder_bulk_cancel",
              "email_finder_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_finder_bulk_status",
                "email_finder_bulk_download",
                "email_finder_bulk_cancel",
                "email_finder_bulk_remove",
              ]),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ list_id }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_finder/download/result`,
          { list_id },
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        if (response.data.status === "failed") {
          throw new Error(JSON.stringify(response.data.error));
        }

        const downloadUrl = response.data.data.url;

        return {
          structuredContent: {
            status: "success",
            data: {
              list_id,
              url: downloadUrl,
            },
            next_action: {
              tool: "email_finder_bulk_remove",
              description:
                "Remove the completed bulk finder list if it is no longer required.",
            },
            suggestions: [
              {
                tool: "email_finder_bulk_remove",
                description:
                  "Delete the completed bulk finder list from Clearout.",
              },
            ],
            message: "Bulk email finder results are ready for download.",
          },
          content: [
            {
              type: "text",
              text: `Bulk email finder results are ready.

List ID: ${list_id}

Download URL:
${downloadUrl}

Next Action:
- email_finder_bulk_remove → Remove the completed bulk finder list if it is no longer needed.`,
            },
          ],
        };
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          structuredContent: {
            status: "failure",
            message,
          },
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );

  mcpServer.registerTool(
    "email_finder_bulk_remove",
    {
      title: "Remove Bulk Email Finder List",
      description:
        "Delete a bulk email finder list and its results from Clearout.",
      inputSchema: z.object({
        list_id: z.string().describe("The list_id of the finder job to remove"),
        ignore_result: z
          .boolean()
          .default(false)
          .optional()
          .describe(
            "Force removal even if a download is currently in progress",
          ),
      }),
      outputSchema: z.object({
        status: z.enum(["success", "failure"]),
        data: z
          .object({
            name: z.string(),
            source: z.string(),
            created_on: z.string(),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_finder_bulk_status",
              "email_finder_bulk_download",
              "email_finder_bulk_cancel",
              "email_finder_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_finder_bulk_status",
                "email_finder_bulk_download",
                "email_finder_bulk_cancel",
                "email_finder_bulk_remove",
              ]),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ list_id, ignore_result }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_finder/list/remove`,
          {
            list_id,
            ...(ignore_result !== undefined ? { ignore_result } : {}),
          },
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        if (response.data.status === "failed") {
          throw new Error(JSON.stringify(response.data.error));
        }

        return {
          structuredContent: {
            status: "success",
            data: {
              name: response.data.data.name,
              source: response.data.data.source,
              created_on: response.data.data.created_on,
            },
            message: "Bulk email finder list removed successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk email finder list removed successfully.

Name: ${response.data.data.name}
Source: ${response.data.data.source}
Created On: ${response.data.data.created_on}`,
            },
          ],
        };
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          structuredContent: {
            status: "failure",
            message,
          },
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );

  mcpServer.registerTool(
    "email_finder_bulk_cancel",
    {
      title: "Cancel Bulk Email Finder",
      description: "Cancel an active bulk email finder job.",
      inputSchema: z.object({
        list_id: z
          .string()
          .describe("The list_id of the running finder job to cancel"),
      }),
      outputSchema: z.object({
        status: z.enum(["success", "failure"]),
        data: z
          .object({
            name: z.string(),
            source: z.string(),
            created_on: z.string(),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_finder_bulk_status",
              "email_finder_bulk_download",
              "email_finder_bulk_cancel",
              "email_finder_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_finder_bulk_status",
                "email_finder_bulk_download",
                "email_finder_bulk_cancel",
                "email_finder_bulk_remove",
              ]),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ list_id }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_finder/list/cancel`,
          { list_id },
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        if (response.data.status === "failed") {
          throw new Error(JSON.stringify(response.data.error));
        }

        return {
          structuredContent: {
            status: "success",
            data: {
              name: response.data.data.name,
              source: response.data.data.source,
              created_on: response.data.data.created_on,
            },
            next_action: {
              tool: "email_finder_bulk_remove",
              description:
                "Remove the cancelled bulk email finder list if it is no longer required.",
            },
            suggestions: [
              {
                tool: "email_finder_bulk_remove",
                description: "Delete the cancelled bulk email finder list.",
              },
            ],
            message: "Bulk email finder cancelled successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk email finder cancelled successfully.

Name: ${response.data.data.name}
Source: ${response.data.data.source}
Created On: ${response.data.data.created_on}

Next Action:
- email_finder_bulk_remove → Remove the cancelled bulk email finder list.`,
            },
          ],
        };
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          structuredContent: {
            status: "failure",
            message,
          },
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );
}
