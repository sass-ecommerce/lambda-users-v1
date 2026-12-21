output "api_users_base_url" {
  description = "URL base del API de usuarios (<base>/users/me)"
  value       = aws_api_gateway_stage.this.invoke_url
}

output "lambda_names" {
  description = "Lambdas del repositorio"
  value = [
    module.get_me.lambda_name,
    module.update_me.lambda_name,
    module.delete_me.lambda_name,
  ]
}
