# Parámetros publicados por ctv-infraestructura-aws (module "secrets").

data "aws_ssm_parameter" "lambda_role_arn" {
  name = "/${local.stage}/${local.project}/iam/lambda-role-arn"
}

data "aws_ssm_parameter" "cognito_user_pool_id" {
  name = "/${local.stage}/${local.project}/cognito/user-pool-id"
}
