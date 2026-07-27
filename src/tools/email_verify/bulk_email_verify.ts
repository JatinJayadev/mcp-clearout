import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

export function registerBulkVerifyTools(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "email_verify_bulk_start",
    {
      title: "Start Bulk Email Verification",
      description:
        "Upload a CSV or XLSX file and start a bulk email verification job. After success, poll email_verify_bulk_status with the returned list_id.",
      inputSchema: z.object({
        file: z.string().describe("Base64-encoded CSV or XLSX file content."),
        optimize: z
          .enum(["highest_accuracy", "fastest_turnaround"])
          .default("highest_accuracy")
          .optional()
          .describe("Verification strategy"),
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
              "email_verify_bulk_status",
              "email_verify_bulk_download",
              "email_verify_bulk_cancel",
              "email_verify_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.string(),
              description: z.string(),
            }),
          )
          .optional(),
        message: z.string(),
      }),
    },
    async ({ file, optimize, ignore_duplicate_file }, ctx) => {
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
        const decoded = Buffer.from(file, "base64");
        const blob = new Blob([decoded], { type: "text/csv" });
        formData.append("file", blob, "emails_to_verify.csv");

        if (optimize) formData.append("optimize", optimize);
        if (ignore_duplicate_file !== undefined)
          formData.append(
            "ignore_duplicate_file",
            String(ignore_duplicate_file),
          );

        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_verify/bulk`,
          formData,
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );
        const listId = response.data?.data?.list_id;

        if (!listId) {
          // handle failure — surface the actual API error message
          return {
            isError: true,
            content: [{ type: "text", text: JSON.stringify(response.data) }],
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
              tool: "email_verify_bulk_status",
              description:
                "Check the progress of the queued bulk verification job.",
            },
            suggestions: [
              {
                tool: "email_verify_bulk_status",
                description: "Monitor the verification progress.",
              },
              {
                tool: "email_verify_bulk_cancel",
                description: "Cancel the job if it is no longer required.",
              },
            ],
            message: "Bulk verification has been queued successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk verification started successfully.
List ID: ${listId}
Status: queued
Next Action:
- email_verify_bulk_status → Check the progress of this verification job.
Other Available Actions:
- email_verify_bulk_cancel → Cancel the running verification if needed.`,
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
    "email_verify_bulk_status",
    {
      title: "Check Bulk Email Verification Status",
      description:
        "Check a bulk email verification job status. Poll this tool until progress_status is completed, then call email_verify_bulk_download.",
      inputSchema: z.object({
        list_id: z
          .string()
          .describe("The list_id received from email_verify_bulk_start"),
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
            percentile: z.number(),
          })
          .optional(),
        next_action: z
          .object({
            tool: z.enum([
              "email_verify_bulk_status",
              "email_verify_bulk_download",
              "email_verify_bulk_cancel",
              "email_verify_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_verify_bulk_status",
                "email_verify_bulk_download",
                "email_verify_bulk_cancel",
                "email_verify_bulk_remove",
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
          `${clearoutApiBaseUrl}/email_verify/bulk/progress_status`,
          {
            params: { list_id },
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        const progressStatus = response.data.data.progress_status;
        const percentile = response.data.data.percentile;

        let nextAction;
        let suggestions;

        switch (progressStatus) {
          case "queued":
          case "running":
            nextAction = {
              tool: "email_verify_bulk_status" as const,
              description:
                "Check the progress again until the verification completes.",
            };

            suggestions = [
              {
                tool: "email_verify_bulk_status" as const,
                description: "Monitor the verification progress.",
              },
              {
                tool: "email_verify_bulk_cancel" as const,
                description: "Cancel the verification job if required.",
              },
            ];
            break;

          case "completed":
            nextAction = {
              tool: "email_verify_bulk_download" as const,
              description: "Download the completed verification results.",
            };

            suggestions = [
              {
                tool: "email_verify_bulk_download" as const,
                description: "Download the verification results.",
              },
              {
                tool: "email_verify_bulk_remove" as const,
                description:
                  "Remove the verification list after downloading the results.",
              },
            ];
            break;

          case "cancelled":
            nextAction = {
              tool: "email_verify_bulk_remove" as const,
              description: "Remove the cancelled verification list.",
            };

            suggestions = [
              {
                tool: "email_verify_bulk_remove" as const,
                description: "Delete the cancelled verification list.",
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
            message: `Bulk verification is currently ${progressStatus}.`,
          },
          content: [
            {
              type: "text",
              text: `Bulk verification status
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
    "email_verify_bulk_download",
    {
      title: "Download Bulk Email Verification Results",
      description:
        "Get the result download URL for a completed bulk email verification job. Only call after email_verify_bulk_status returns completed.",
      inputSchema: z.object({
        list_id: z.string().describe("The list_id of the completed job"),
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
              "email_verify_bulk_status",
              "email_verify_bulk_download",
              "email_verify_bulk_cancel",
              "email_verify_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_verify_bulk_status",
                "email_verify_bulk_download",
                "email_verify_bulk_cancel",
                "email_verify_bulk_remove",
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
          `${clearoutApiBaseUrl}/download/result`,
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
              tool: "email_verify_bulk_remove",
              description:
                "Remove the completed bulk verification list if it is no longer required.",
            },
            suggestions: [
              {
                tool: "email_verify_bulk_remove",
                description:
                  "Delete the completed bulk verification list from Clearout.",
              },
            ],
            message: "Bulk verification results are ready for download.",
          },
          content: [
            {
              type: "text",
              text: `Bulk verification results are ready.
List ID: ${list_id}
Download URL:
${downloadUrl}
Next Action:
- email_verify_bulk_remove → Remove the completed verification list if it is no longer needed.`,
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
    "email_verify_bulk_remove",
    {
      title: "Remove Bulk Email Verification List",
      description:
        "Delete a bulk verification list and its results from Clearout.",
      inputSchema: z.object({
        list_id: z.string().describe("The list_id of the job to remove"),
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
              "email_verify_bulk_status",
              "email_verify_bulk_download",
              "email_verify_bulk_cancel",
              "email_verify_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_verify_bulk_status",
                "email_verify_bulk_download",
                "email_verify_bulk_cancel",
                "email_verify_bulk_remove",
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
          `${clearoutApiBaseUrl}/email_verify/list/remove`,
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
            message: "Bulk verification list removed successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk verification list removed successfully.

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
    "email_verify_bulk_cancel",
    {
      title: "Cancel Bulk Email Verification",
      description: "Cancel an active bulk email verification job.",
      inputSchema: z.object({
        list_id: z
          .string()
          .describe("The list_id of the running job to cancel"),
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
              "email_verify_bulk_status",
              "email_verify_bulk_download",
              "email_verify_bulk_cancel",
              "email_verify_bulk_remove",
            ]),
            description: z.string(),
          })
          .optional(),
        suggestions: z
          .array(
            z.object({
              tool: z.enum([
                "email_verify_bulk_status",
                "email_verify_bulk_download",
                "email_verify_bulk_cancel",
                "email_verify_bulk_remove",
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
          `${clearoutApiBaseUrl}/email_verify/list/cancel`,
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
              tool: "email_verify_bulk_remove",
              description:
                "Remove the cancelled bulk verification list if it is no longer required.",
            },
            suggestions: [
              {
                tool: "email_verify_bulk_remove",
                description: "Delete the cancelled verification list.",
              },
            ],
            message: "Bulk verification cancelled successfully.",
          },
          content: [
            {
              type: "text",
              text: `Bulk verification cancelled successfully.
Name: ${response.data.data.name}
Source: ${response.data.data.source}
Created On: ${response.data.data.created_on}
Next Action:
- email_verify_bulk_remove → Remove the cancelled verification list.`,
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
