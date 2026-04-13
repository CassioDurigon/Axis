# Usa a imagem oficial do PHP com Apache
FROM php:8.2-apache

# Instala as extensões necessárias para o MySQL (PDO)
RUN docker-php-ext-install pdo pdo_mysql

# Habilita o mod_rewrite do Apache (útil para URLs amigáveis e rotas)
RUN a2enmod rewrite

# Define o diretório de trabalho padrão
WORKDIR /var/www/html

# Copia todos os arquivos do projeto para dentro do container
COPY . /var/www/html/

# Cria a pasta de sessões (caso não exista) e ajusta as permissões
# O Apache roda sob o usuário 'www-data', ele precisa gravar os arquivos de sessão aqui
RUN mkdir -p /var/www/html/sessions \
    && chown -R www-data:www-data /var/www/html/sessions \
    && chmod -R 775 /var/www/html/sessions

# Expõe a porta 80 (padrão do Apache dentro do container)
EXPOSE 80