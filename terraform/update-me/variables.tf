variable "project" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "role_arn" {
  type = string
}

variable "stage" {
  type = string
}

variable "api_execution_arn" {
  type        = string
  description = "execution_arn de ctv-api-users-<env>"
}

variable "cognito_user_pool_id" {
  type        = string
  description = "User pool donde se cambian atributos y se borran cuentas"
}

variable "tags" {
  type    = map(string)
  default = {}
}
