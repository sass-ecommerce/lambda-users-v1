output "lambda_names" {
  description = "Lambdas del repositorio"
  value = [
    module.get_me.lambda_name,
    module.update_me.lambda_name,
    module.delete_me.lambda_name,
  ]
}
