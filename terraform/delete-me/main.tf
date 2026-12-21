# DELETE /users/me: borrado lógico y borrado de la cuenta en Cognito.

locals {
  function_name              = "${var.project}-lambda-delete-me-${var.stage}-01"
  dynamodb_table_users_write = "${var.project}-tbl-users-write-${var.stage}"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.handler"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../delete-me.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../delete-me.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  environment_variables = {
    STAGE                      = var.stage
    REGION                     = var.aws_region
    DYNAMODB_TABLE_USERS_WRITE = local.dynamodb_table_users_write
    COGNITO_USER_POOL_ID       = var.cognito_user_pool_id
  }

  # Solo su método y su ruta de la API pueden invocarla.
  permissions = {
    allow_api_gateway = {
      action     = "lambda:InvokeFunction"
      principal  = "apigateway.amazonaws.com"
      source_arn = "${var.api_execution_arn}/*/DELETE/users/me"
    }
  }

  tags = var.tags
}
