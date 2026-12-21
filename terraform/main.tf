# Una carpeta por Lambda (igual que lambda-categories-v1), cada una con el
# módulo compartido ctv-infraestructura-aws/modules/lambda y el rol compartido.
# Añadir un endpoint: carpeta en src/functions/ y en terraform/, su module aquí
# y su ruta en api-gateway.yaml.

module "get_me" {
  source = "./get-me"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "update_me" {
  source = "./update-me"

  project              = local.project
  role_arn             = data.aws_ssm_parameter.lambda_role_arn.value
  stage                = local.stage
  aws_region           = var.aws_region
  api_execution_arn    = aws_api_gateway_rest_api.this.execution_arn
  cognito_user_pool_id = data.aws_ssm_parameter.cognito_user_pool_id.value
  tags                 = local.tags
}

module "delete_me" {
  source = "./delete-me"

  project              = local.project
  role_arn             = data.aws_ssm_parameter.lambda_role_arn.value
  stage                = local.stage
  aws_region           = var.aws_region
  api_execution_arn    = aws_api_gateway_rest_api.this.execution_arn
  cognito_user_pool_id = data.aws_ssm_parameter.cognito_user_pool_id.value
  tags                 = local.tags
}
