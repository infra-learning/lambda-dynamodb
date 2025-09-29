import { APIGatewayEvent, Context, APIGatewayProxyResult } from "aws-lambda"
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const doc = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME || "";

type APIGwEvent = {
  requestContext: { http: { method: string; path: string } };
  pathParameters?: Record<string, string>;
  queryStringParameters?: Record<string, string>;
  body?: string | null;
}

const json = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const handler = async (event: APIGwEvent) => {
  const { method, path  } = event.requestContext.http;
  const itemId = event.pathParameters?.itemId;

  try {
    if (method === "GET" && path.endsWith("/items") && !itemId) {
      const res = await doc.send(new ScanCommand({ TableName: TABLE_NAME }));
      return json(200, res.Items ?? []);
    }

    if (method === "GET" && itemId) {
      const res = await doc.send(new GetCommand({ TableName: TABLE_NAME, Key: { itemId } }));
      return res.Item ? json(200, res.Item) : json(404, { message: "Not found" });
    }

    if (method === "POST") {
      const body = JSON.parse(event.body ?? "{}");
      if (!body.itemId) return json(400, { message: "itemId is required" });
      await doc.send(new PutCommand({ TableName: TABLE_NAME, Item: body }));
      return json(201, body);
    }

    if (method === "PUT" && itemId) {
      const body = JSON.parse(event.body ?? "{}");
      const updatable = ["name", "value"];
      const entries = Object.entries(body).filter(([k]) => updatable.includes(k));
      if (entries.length === 0) return json(400, { message: "no updatable fields" });

      const expNames: Record<string, string> = {};
      const expValues: Record<string, unknown> = {};
      const sets: string[] = [];
      entries.forEach(([k, v], idx) => {
        const nk = `#k${idx}`, nv = `:v${idx}`;
        expNames[nk] = k;
        expValues[nv] = v;
        sets.push(`${nk} = ${nv}`);
      });

      const res = await doc.send(new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { itemId },
        UpdateExpression: `SET ${sets.join(", ")}`,
        ExpressionAttributeNames: expNames,
        ExpressionAttributeValues: expValues,
        ReturnValues: "ALL_NEW",
      }));
      return json(200, res.Attributes ?? {});
    }

    if (method === "DELETE" && itemId) {
      await doc.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { itemId } }));
      return json(204, {});
    }

    return json(405, { message: "method not allowed" });
  } catch (error: any) {
    return json(500, { message: "Internal error", error: error.message ?? String(error) });
  }
}
