import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { Table, AttributeType } from 'aws-cdk-lib/aws-dynamodb';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { HttpApi, CorsHttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';

export class LambdaDynamodbStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);
    const itemTable = new Table(this, "items", {
      partitionKey: {
        name: "itemId",
        type: AttributeType.STRING,
      },
      tableName: "items",
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const func = new NodejsFunction(this, "Function", {
      entry: "lib/lambda/handler.ts",
      runtime: Runtime.NODEJS_18_X,
      environment: {
        TABLE_NAME: itemTable.tableName,
      }
    });

    itemTable.grantReadWriteData(func);

    const api = new HttpApi(this, "Api", {
      corsPreflight: {
        allowHeaders: ["content-type"],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.PUT,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: ["*"],
      }
    });

    const integration = new HttpLambdaIntegration("lambdaIntegration", func);

    api.addRoutes({ path: "/items", methods: [ "GET", "POST" ] as any, integration });
    api.addRoutes({ path: "/items/{itemId}", methods: [ "GET", "PUT", "DELETE" ] as any, integration });

    this.exportValue(api.apiEndpoint, { name: "ApiEndpoint" });
  }
}
